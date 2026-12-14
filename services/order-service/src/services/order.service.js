const { createHash } = require('node:crypto');
const { AppError } = require('../lib/errors');
const { createRevenueReport } = require('./revenue.service');

const CANCELLABLE = ['PENDING', 'PAYMENT_FAILED', 'PAID', 'APPROVED', 'PROCESSING'];
const STATUS_TRANSITIONS = {
  APPROVED: ['PAID'],
  PROCESSING: ['APPROVED'],
  SHIPPED: ['APPROVED', 'PROCESSING'],
  DELIVERED: ['SHIPPED'],
};
const toStockItems = (items) => items.map(({ productId, quantity }) => ({ productId, quantity }));
const include = { items: true, history: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } };

function createOrderService({ prisma, cartClient, productClient, paymentClient, logger = console }) {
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

  async function resumeOrder(id, reportStockError = false) {
    let order = await readOrder(id);
    while (order?.operation) {
      const items = toStockItems(order.items);
      switch (order.operation) {
        case 'RESERVE':
          try {
            await productClient.reserveStock(items, id);
          } catch (error) {
            if (![404, 409].includes(error.upstreamStatus ?? error.status)) throw error;
            const changed = await advance(order, {
              status: 'REJECTED', operation: null, rejectionReason: 'Linh kiện không còn đủ để giữ hàng.',
            }, null, 'Linh kiện không còn đủ để giữ hàng.');
            if (changed && reportStockError) throw new AppError(409, 'Linh kiện không còn đủ để giữ hàng.');
            break;
          }
          await advance(order, { operation: 'PAY' });
          break;
        case 'PAY': {
          const payment = await paymentClient.pay({ orderId: id, userId: order.userId, amount: Number(order.totalAmount) });
          if (!payment?.id || !['SUCCESS', 'FAILED'].includes(payment.status)) {
            throw new AppError(503, 'Đang chờ đối soát thanh toán demo.');
          }
          const paid = payment.status === 'SUCCESS';
          await advance(order, {
            status: paid ? 'PAID' : 'PAYMENT_FAILED',
            paymentId: payment.id,
            paymentStatus: payment.status,
            operation: paid ? 'CLEAR_CART' : 'RELEASE_FAILED',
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
        case 'CANCEL':
        case 'REJECT': {
          const paid = order.paymentStatus === 'SUCCESS' || (
            order.legacyStock && ['PAID', 'APPROVED', 'PROCESSING'].includes(order.status)
          );
          if (paid && order.paymentId) await paymentClient.refund(order.paymentId);
          if (order.status !== 'PAYMENT_FAILED') await productClient.releaseStock(items, id, order.legacyStock);
          await advance(order, {
            status: order.operation === 'CANCEL' ? 'CANCELLED' : 'REJECTED',
            paymentStatus: paid && order.paymentId ? 'REFUNDED' : order.paymentStatus,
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

  async function continueCheckout(id) {
    try {
      return await resumeOrder(id, true);
    } catch (error) {
      if (error.status === 409) throw error;
      logger.error(`Checkout for order ${id} will be retried.`);
      return readOrder(id);
    }
  }

  async function createOrder({ userId, token, shipping, checkoutKey }) {
    const requestHash = createHash('sha256').update(JSON.stringify(shipping)).digest('hex');
    const findPrevious = () => prisma.order.findFirst({ where: { userId, checkoutKey }, include });
    const replay = (order) => {
      if (order.requestHash !== requestHash) throw new AppError(409, 'Checkout key was used with different details');
      return continueCheckout(order.id);
    };
    if (checkoutKey) {
      const previous = await findPrevious();
      if (previous) return replay(previous);
    }
    const cart = await cartClient.getCart(token);
    if (!cart?.items?.length) throw new AppError(400, 'Cart is empty');
    if (cart.items.length > 100) throw new AppError(400, 'Cart items exceed the checkout limit');
    const lines = await Promise.all(cart.items.map((item) => loadLine(item, token)));
    const totalCents = lines.reduce((sum, line) => sum + Math.round(Number(line.unitPrice) * 100) * line.quantity, 0);
    if (!Number.isSafeInteger(totalCents) || totalCents <= 0 || totalCents > 999999999999) {
      throw new AppError(400, 'Order total is outside the supported range');
    }
    let order;
    try {
      order = await prisma.order.create({
        data: {
          userId, ...shipping, checkoutKey, requestHash,
          status: 'PENDING', paymentStatus: 'PENDING', operation: 'RESERVE',
          totalAmount: (totalCents / 100).toFixed(2),
          cartSnapshot: cart.items.map(({ id, quantity, updatedAt }) => ({ id, quantity, updatedAt })),
          items: { create: lines },
          history: { create: { status: 'PENDING', actorId: userId } },
        },
      });
    } catch (error) {
      if (error.code !== 'P2002' || !checkoutKey) throw error;
      const previous = await findPrevious();
      if (!previous) throw error;
      return replay(previous);
    }
    return continueCheckout(order.id);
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
    if (order.operation === operation) return finishStop(id);
    const allowed = reject ? ['PENDING', 'PAID'] : CANCELLABLE;
    if (order.operation || !allowed.includes(order.status)) {
      throw new AppError(409, 'Order cannot be cancelled or rejected in its current state');
    }
    const changed = await advance(order, { operation, operationActor: userId, ...(reason ? { rejectionReason: reason } : {}) });
    if (!changed) throw new AppError(409, 'Order status changed. Reload and retry.');
    return finishStop(id);
  }

  async function finishStop(id) {
    try { return await resumeOrder(id); }
    catch { throw new AppError(502, 'Yêu cầu đã được ghi nhận và đang chờ thử lại.'); }
  }

  async function updateStatus({ id, status, userId }) {
    const order = await getOrder({ id, role: 'ADMIN' });
    if (order.status === status) return order;
    if (order.operation || !STATUS_TRANSITIONS[status]?.includes(order.status)) {
      throw new AppError(409, `Cannot change status from ${order.status} to ${status}`);
    }
    if (status === 'APPROVED' && !order.legacyStock) await productClient.confirmStock(id);
    const changed = await advance(order, { status, ...(status === 'DELIVERED' ? { completedAt: new Date() } : {}) }, userId);
    if (!changed) throw new AppError(409, 'Order status changed. Reload and retry.');
    return readOrder(id);
  }

  async function retryPending() {
    const orders = await prisma.order.findMany({
      where: { operation: { not: null } }, orderBy: { updatedAt: 'asc' }, take: 20,
      select: { id: true, operation: true },
    });
    await Promise.allSettled(orders.map(async ({ id, operation }) => {
      try {
        await resumeOrder(id);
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
