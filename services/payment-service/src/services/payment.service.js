import { ApiError } from '../utils/api-error.js';
import { randomUUID } from 'node:crypto';

const CHECK_INTERVAL_MS = 60_000;
const CHECK_WINDOW_MS = 24 * 60 * 60_000;

function sameAmount(a, b) {
  return Number(a) === Number(b);
}

/** What clients (and order-service) get to see. providerRef / idempotencyKey stay internal. */
export function toPublicPayment(payment, includeLink = false) {
  return {
    id: payment.id,
    orderId: payment.orderId,
    userId: payment.userId,
    amount: Number(payment.amount),
    status: payment.status,
    provider: payment.provider,
    failureReason: payment.failureReason ?? null,
    refundedAt: payment.refundedAt ?? null,
    createdAt: payment.createdAt,
    ...(includeLink && payment.status === 'PENDING' && payment.expiresAt > new Date()
      ? { paymentUrl: payment.paymentUrl, expiresAt: payment.expiresAt } : {})
  };
}

/**
 * Business logic of payment-service. Dependencies are injected so it can be unit-tested
 * without a database or a real payment gateway.
 */
export function createPaymentService({ prisma, provider, refundProvider = provider, logger = console }) {
  function assertOwnerOrAdmin(payment, user) {
    // 404 (not 403) so other people's payment ids cannot be probed
    if (!payment || (user.role !== 'admin' && payment.userId !== user.id)) {
      throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'The payment was not found.');
    }
  }

  async function reconcilePending(tx, payment) {
    const now = Date.now();
    if (payment.status !== 'PENDING' || payment.provider !== provider.name || !provider.lookup ||
        now - payment.updatedAt.getTime() < CHECK_INTERVAL_MS ||
        now - payment.createdAt.getTime() > CHECK_WINDOW_MS) return payment;

    // Throttle QueryDR even when the result remains unconfirmed.
    const outcome = await provider.lookup(payment).catch(() => null);
    const data = outcome ? { ...outcome, paymentUrl: null } : { updatedAt: new Date() };
    await tx.payment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data });
    return tx.payment.findUnique({ where: { id: payment.id } });
  }

  async function createPayment({ userId, orderId, amount, idempotencyKey, clientIp }) {
    return prisma.$transaction(
      async (tx) => {
        // Serialise concurrent requests for the same order: no double charge.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${orderId}))`;

        // 1. Replay of a request we already handled
        if (idempotencyKey) {
          const previous = await tx.payment.findUnique({ where: { idempotencyKey } });

          if (previous) {
            if (
              previous.userId !== userId ||
              previous.orderId !== orderId ||
              !sameAmount(previous.amount, amount)
            ) {
              throw new ApiError(
                409,
                'IDEMPOTENCY_KEY_REUSED',
                'This Idempotency-Key was already used for a different request.'
              );
            }

            return { payment: toPublicPayment(await reconcilePending(tx, previous), true), created: false };
          }
        }

        // 2. An order can be paid only once
        const alreadyPaid = await tx.payment.findFirst({
          where: { orderId, status: 'SUCCESS' }
        });

        if (alreadyPaid) {
          if (alreadyPaid.userId === userId && sameAmount(alreadyPaid.amount, amount)) {
            return { payment: toPublicPayment(alreadyPaid), created: false };
          }

          throw new ApiError(409, 'ORDER_ALREADY_PAID', 'This order has already been paid.');
        }

        // 3. Start a payment attempt with a stable reference for the provider.
        const id = randomUUID();
        const createdAt = new Date();
        let outcome;

        try {
          outcome = await provider.charge({ id, orderId, amount, clientIp, createdAt });
        } catch (error) {
          logger.error('Payment provider error for order ' + orderId + ': ' + error.message);
          outcome = { status: 'FAILED', providerRef: null, failureReason: error.code === 'VNPAY_AMOUNT_INVALID'
            ? error.code : 'PROVIDER_ERROR' };
        }

        // 4. Record the attempt, success or not
        const payment = await tx.payment.create({
          data: {
            id,
            createdAt,
            orderId,
            userId,
            amount,
            status: outcome.status,
            provider: provider.name,
            providerRef: outcome.providerRef ?? null,
            failureReason: outcome.failureReason ?? null,
            paymentUrl: outcome.paymentUrl ?? null,
            expiresAt: outcome.expiresAt ?? null,
            idempotencyKey
          }
        });

        return { payment: toPublicPayment(payment, true), created: true };
      },
      // The lock is held while the provider answers; a real gateway may be slower than the default 5 s.
      { timeout: 15000, maxWait: 5000 }
    );
  }

  async function getPayment({ id, user }) {
    const payment = await prisma.payment.findUnique({ where: { id } });
    assertOwnerOrAdmin(payment, user);
    return toPublicPayment(payment, true);
  }

  async function verifySandboxPayment(query) {
    const verified = provider.verifyCallback?.(query);
    if (!verified) return { code: '97', message: 'Invalid checksum or callback' };
    const payment = await prisma.payment.findUnique({ where: { id: verified.id } });
    if (!payment || payment.provider !== provider.name) return { code: '01', message: 'Order not found' };
    if (verified.amount !== Math.round(Number(payment.amount) * 100)) return { code: '04', message: 'Invalid amount' };
    return { code: '00', payment, outcome: verified.outcome };
  }

  async function confirmSandboxPayment(query) {
    const { code, message, payment, outcome } = await verifySandboxPayment(query);
    if (code !== '00') return { RspCode: code, Message: message };
    if (!outcome) return { RspCode: '99', Message: 'Payment status not final' };
    const { count } = await prisma.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { ...outcome, paymentUrl: null }
    });
    return count ? { RspCode: '00', Message: 'Confirm success' } : { RspCode: '02', Message: 'Order already confirmed' };
  }

  async function sandboxReturnLocation(query) {
    const { code, payment } = await verifySandboxPayment(query);
    if (code !== '00') throw new ApiError(400, 'VNPAY_RETURN_INVALID', 'Không xác minh được giao dịch VNPAY Sandbox.');
    return new URL('/orders/' + encodeURIComponent(payment.orderId), provider.frontend).href;
  }

  async function listPayments({ user, orderId, limit, offset }) {
    const where = {};

    if (user.role !== 'admin') {
      where.userId = user.id;
    }

    if (orderId !== undefined) {
      where.orderId = orderId;
    }

    const [rows, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset
      }),
      prisma.payment.count({ where })
    ]);

    return {
      data: rows.map(toPublicPayment),
      pagination: { total, limit, offset }
    };
  }

  async function refundPayment({ id }) {
    const before = await prisma.payment.findUnique({ where: { id } });
    if (!before) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'The payment was not found.');
    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${before.orderId}))`;
      const payment = await tx.payment.findUnique({ where: { id } });
      if (payment.status === 'REFUNDED') return toPublicPayment(payment);
      if (payment.status !== 'SUCCESS') {
        throw new ApiError(409, 'PAYMENT_NOT_REFUNDABLE', 'Only successful payments can be refunded.');
      }
      try {
        await refundProvider.refund({ providerRef: payment.providerRef, amount: Number(payment.amount) });
      } catch {
        logger.error('Refund rejected for payment ' + id);
        throw new ApiError(502, 'REFUND_REJECTED', 'The simulated refund could not be completed.');
      }
      await tx.payment.updateMany({
        where: { id, status: 'SUCCESS' },
        data: { status: 'REFUNDED', refundedAt: new Date() }
      });
      return toPublicPayment(await tx.payment.findUnique({ where: { id } }));
    }, { timeout: 15000, maxWait: 5000 });
  }

  return { createPayment, getPayment, listPayments, refundPayment, confirmSandboxPayment, sandboxReturnLocation };
}
