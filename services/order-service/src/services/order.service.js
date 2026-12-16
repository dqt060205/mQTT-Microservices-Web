const { createHash } = require('node:crypto');
const { AppError } = require('../lib/errors');
const { createRevenueReport } = require('./revenue.service');

const CANCELLABLE = ['PENDING', 'AWAITING_APPROVAL', 'PAYMENT_FAILED', 'PAID', 'APPROVED', 'PROCESSING'];
const STATUS_TRANSITIONS = {
  APPROVED: ['PAID', 'AWAITING_APPROVAL'],
  PROCESSING: ['APPROVED'],
  SHIPPED: ['APPROVED', 'PROCESSING'],
  DELIVERED: ['SHIPPED'],
};
const toStockItems = (items) => items.map(({ productId, quantity }) => ({ productId, quantity }));
const include = { items: true, history: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } };
const CHECKOUT_TERMINAL = ['PAYMENT_FAILED', 'CANCELLED', 'REJECTED'];

function createOrderService({ prisma, cartClient, productClient, paymentClient, userClient, logger = console }) {
  async function loadLine(cartItem, token) {
    const { productId, quantity } = cartItem;
    let product;
    try {
      product = await productClient.getProduct(productId, token);
    } catch (error) {
      if (error.upstreamStatus === 404) throw new AppError(400, 'A product in the cart is no longer available');
      throw error;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999 || product.stock < quantity) {
      throw new AppError(409, 'The cart contains a quantity that is no longer available');
    }
    return { productId, quantity, productName: product.name, imageUrl: product.imageUrl ?? null, unitPrice: Number(product.price).toFixed(2) };
  }

  function readOrder(id) {
    return prisma.order.findFirst({ where: { id }, include });
  }

  async function advance(order, data, actorId, reason) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({
        where: { id: order.id, status: order.status, operation: order.operation ?? null },
        data,
      });
      if (count && data.status && data.status !== order.status) {
        await tx.orderStatusHistory.create({ data: { orderId: order.id, status: data.status, actorId, reason } });
      }
      return Boolean(count);
    });
  }

  async function resumeOrder(id, reportStockError = false, clientIp) {
    let order = await readOrder(id);
    while (order?.operation) {
      const items = toStockItems(order.items);
      const cashOnDelivery = order.paymentMethod === 'COD';
      switch (order.operation) {
        case 'RESERVE':
          try {
            await productClient.reserveStock(items, id);
          } catch (error) {
            if (![404, 409].includes(error.upstreamStatus ?? error.status)) throw error;
            const changed = await advance(order, {
              status: 'REJECTED', operation: null, rejectionReason: 'Linh kiện không còn đủ để giữ hàng.',
              ...(cashOnDelivery ? { paymentStatus: 'CANCELLED' } : {}),
            }, null, 'Linh kiện không còn đủ để giữ hàng.');
            if (changed && reportStockError) throw new AppError(409, 'Linh kiện không còn đủ để giữ hàng.');
            break;
          }
          await advance(order, cashOnDelivery
            ? { status: 'AWAITING_APPROVAL', operation: 'CLEAR_CART' }
            : { operation: 'PAY' });
          break;
        case 'PAY': {
          const payment = await paymentClient.pay({
            orderId: id, userId: order.userId, amount: Number(order.totalAmount), ...(clientIp ? { clientIp } : {}),
          });
          if (payment?.id && payment.status === 'PENDING') {
            if (!order.paymentId) await advance(order, { paymentId: payment.id });
            const latest = await readOrder(id);
            return latest?.status === 'PENDING' && latest.operation === 'PAY' && payment.paymentUrl
              ? { ...latest, paymentUrl: payment.paymentUrl } : latest;
          }
          if (!payment?.id || !['SUCCESS', 'FAILED'].includes(payment.status)) {
            throw new AppError(503, 'Đang chờ đối soát thanh toán demo.');
          }
          const paid = payment.status === 'SUCCESS';
          const expired = payment.status === 'FAILED' && payment.failureReason === 'VNPAY_EXPIRED';
          await advance(order, {
            status: paid ? 'PAID' : expired ? 'CANCELLED' : 'PAYMENT_FAILED',
            paymentId: payment.id,
            paymentStatus: payment.status,
            operation: paid ? 'CLEAR_CART' : 'RELEASE_FAILED',
            ...(expired ? { rejectionReason: 'Đã hủy tự động do quá thời hạn thanh toán VNPAY.' } : {}),
          });
          break;
        }
        case 'CLEAR_CART':
          await cartClient.clearCart(order.userId, order.cartSnapshot ?? []);
          await advance(order, { operation: null });
          break;
        case 'RELEASE_FAILED':
          await productClient.releaseStock(items, id);
          await advance(order, { operation: null });
          break;
        case 'APPROVE':
          if (!order.legacyStock) await productClient.confirmStock(id);
          await advance(order, { status: 'APPROVED', operation: null, operationActor: null }, order.operationActor);
          break;
        case 'CANCEL':
        case 'REJECT': {
          const paid = order.paymentStatus === 'SUCCESS' || (
            order.legacyStock && ['PAID', 'APPROVED', 'PROCESSING'].includes(order.status)
          );
          if (paid && order.paymentId) await paymentClient.refund(order.paymentId);
          if (order.status !== 'PAYMENT_FAILED') await productClient.releaseStock(items, id, order.legacyStock);
          await advance(order, {
            status: order.operation === 'CANCEL' ? 'CANCELLED' : 'REJECTED',
            paymentStatus: cashOnDelivery ? 'CANCELLED' : paid && order.paymentId ? 'REFUNDED' : order.paymentStatus,
            operation: null,
            operationActor: null,
          }, order.operationActor, order.rejectionReason);
          break;
        }
      }
      order = await readOrder(id);
    }
    return order;
  }

  async function continueCheckout(id, clientIp) {
    try {
      return await resumeOrder(id, true, clientIp);
    } catch (error) {
      if (error.status === 409) throw error;
      logger.error(`Checkout for order ${id} will be retried.`);
      return readOrder(id);
    }
  }

  async function createOrder({ userId, token, shipping, paymentMethod = 'ONLINE', checkoutKey, clientIp }) {
    // Preserve the hash for retries from clients that submitted shipping fields before profiles were required.
    const requestDetails = paymentMethod === 'ONLINE' ? shipping : { paymentMethod };
    const requestHash = createHash('sha256').update(JSON.stringify(requestDetails)).digest('hex');
    const findPrevious = (db = prisma) => db.order.findFirst({ where: { userId, checkoutKey }, select: { id: true, requestHash: true } });
    const validateReplay = (order) => {
      if (order.requestHash !== requestHash) throw new AppError(409, 'Checkout key was used with different details');
      return order;
    };
    if (checkoutKey) {
      const previous = await findPrevious();
      if (previous) return continueCheckout(validateReplay(previous).id, clientIp);
    }
    const profile = await userClient.getProfile(token);
    const shippingName = profile?.fullName?.trim();
    const shippingPhone = profile?.phone?.trim().replace(/[ .-]/g, '');
    const shippingAddress = profile?.shippingAddress?.trim();
    if (profile?.id !== userId || !shippingName || !/^\+?\d{8,15}$/.test(shippingPhone ?? '') || !shippingAddress || shippingAddress.length < 5) {
      throw new AppError(409, 'Hãy cập nhật họ tên, số điện thoại và địa chỉ nhận hàng trong hồ sơ trước khi đặt hàng.');
    }
    const cart = await cartClient.getCart(token);
    if (!cart?.items?.length) throw new AppError(400, 'Cart is empty');
    if (cart.items.length > 100) throw new AppError(400, 'Cart items exceed the checkout limit');
    const cartSnapshot = cart.items.map(({ id, quantity, updatedAt }) => ({ id, quantity, updatedAt }));
    async function findCartOrder(db) {
      const candidates = await db.order.findMany({
        where: {
          userId,
          cartSnapshot: { array_contains: cartSnapshot },
          OR: [{ status: { notIn: CHECKOUT_TERMINAL } }, { operation: { not: null } }],
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, paymentStatus: true, cartSnapshot: true },
      });
      // Containment ignores array order. Match the count to exclude an earlier, larger cart.
      const exact = candidates.filter((candidate) => candidate.cartSnapshot.length === cartSnapshot.length);
      return exact.find((candidate) => candidate.paymentStatus === 'SUCCESS') ?? exact[0];
    }
    async function findReusableOrder(db) {
      const previous = checkoutKey && await findPrevious(db);
      return previous ? validateReplay(previous) : findCartOrder(db);
    }

    const existing = await findReusableOrder(prisma);
    if (existing) return continueCheckout(existing.id, clientIp);
    let lines;
    try {
      lines = await Promise.all(cart.items.map((item) => loadLine(item, token)));
    } catch (error) {
      // Another request may have committed and reserved the last units while products were loading.
      const existing = await findReusableOrder(prisma);
      if (existing) return continueCheckout(existing.id, clientIp);
      throw error;
    }
    const totalCents = lines.reduce((sum, line) => sum + Math.round(Number(line.unitPrice) * 100) * line.quantity, 0);
    if (!Number.isSafeInteger(totalCents) || totalCents <= 0 || totalCents > 999999999999) {
      throw new AppError(400, 'Order total is outside the supported range');
    }
    let order;
    try {
      order = await prisma.$transaction(async (tx) => {
        // The short database transaction ends before any inventory or payment request.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
        const existing = await findReusableOrder(tx);
        if (existing) return existing;
        return tx.order.create({
          data: {
            userId, shippingName, shippingPhone, shippingAddress, paymentMethod, checkoutKey, requestHash,
            status: 'PENDING', paymentStatus: 'PENDING', operation: 'RESERVE',
            totalAmount: (totalCents / 100).toFixed(2),
            cartSnapshot,
            items: { create: lines },
            history: { create: { status: 'PENDING', actorId: userId } },
          },
        });
      });
    } catch (error) {
      if (error.code !== 'P2002' || !checkoutKey) throw error;
      const previous = await findPrevious();
      if (!previous) throw error;
      return continueCheckout(validateReplay(previous).id, clientIp);
    }
    return continueCheckout(order.id, clientIp);
  }

  async function listOrders({ userId, page, limit, status, search, from, to }) {
    const where = {
      ...(userId ? { userId } : {}),
      ...(status ? { status } : {}),
      ...(search ? { id: { startsWith: search, mode: 'insensitive' } } : {}),
      ...(from || to ? { createdAt: { gte: from && new Date(from), lt: to && new Date(to) } } : {}),
    };
    const [total, data] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit, include }),
    ]);
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async function getOrder({ id, userId, role }) {
    const order = await prisma.order.findFirst({ where: role === 'ADMIN' ? { id } : { id, userId }, include });
    if (!order) throw new AppError(404, 'Order not found');
    return order;
  }

  async function stopOrder({ id, userId, role, reason, reject = false }) {
    const order = await getOrder({ id, userId, role });
    const operation = reject ? 'REJECT' : 'CANCEL';
    const target = reject ? 'REJECTED' : 'CANCELLED';
    if (order.status === target) return order;
    if (order.operation === operation) return finishOperation(id);
    const allowed = reject ? ['PENDING', 'AWAITING_APPROVAL', 'PAID'] : CANCELLABLE;
    if (order.operation || !allowed.includes(order.status)) {
      throw new AppError(409, 'Order cannot be cancelled or rejected in its current state');
    }
    const changed = await advance(order, { operation, operationActor: userId, ...(reason ? { rejectionReason: reason } : {}) });
    if (!changed) throw new AppError(409, 'Order status changed. Reload and retry.');
    return finishOperation(id);
  }

  async function finishOperation(id) {
    try { return await resumeOrder(id); }
    catch { throw new AppError(502, 'Yêu cầu đã được ghi nhận và đang chờ thử lại.'); }
  }

  async function updateStatus({ id, status, userId }) {
    const order = await getOrder({ id, role: 'ADMIN' });
    if (order.status === status) return order;
    if (status === 'APPROVED' && order.operation === 'APPROVE') return finishOperation(id);
    if (order.operation || !STATUS_TRANSITIONS[status]?.includes(order.status)) {
      throw new AppError(409, `Cannot change status from ${order.status} to ${status}`);
    }
    const data = status === 'APPROVED' ? { operation: 'APPROVE', operationActor: userId } : { status };
    if (status === 'DELIVERED') {
      data.completedAt = new Date();
      if (order.paymentMethod === 'COD') data.paymentStatus = 'SUCCESS';
    }
    const changed = await advance(order, data, userId);
    if (!changed) throw new AppError(409, 'Order status changed. Reload and retry.');
    return status === 'APPROVED' ? finishOperation(id) : readOrder(id);
  }

  async function retryPending() {
    const orders = await prisma.order.findMany({
      where: { operation: { not: null } }, orderBy: { updatedAt: 'asc' }, take: 20,
      select: { id: true, operation: true },
    });
    await Promise.allSettled(orders.map(async ({ id, operation }) => {
      try {
        const current = await resumeOrder(id);
        if (current?.status === 'PENDING' && current.operation === 'PAY' && current.paymentId) {
          await prisma.order.updateMany({ where: { id, status: 'PENDING', operation: 'PAY' }, data: { updatedAt: new Date() } });
        }
      } catch {
        logger.error(`Order ${id} is waiting to retry ${operation}.`);
        await prisma.order.updateMany({ where: { id, operation }, data: { updatedAt: new Date() } });
      }
    }));
  }

  async function verifiedPurchase(userId, productId) {
    return Boolean(await prisma.orderItem.findFirst({
      where: { productId, order: { userId, status: 'DELIVERED' } }, select: { id: true },
    }));
  }

  return {
    createOrder, listOrders, getOrder, cancelOrder: stopOrder, updateStatus, retryPending, verifiedPurchase,
    revenueReport: createRevenueReport(prisma),
  };
}

module.exports = { createOrderService, CANCELLABLE, STATUS_TRANSITIONS };
