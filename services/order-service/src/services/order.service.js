const { AppError } = require('../lib/errors');

const CANCELLABLE = ['PENDING', 'PAYMENT_FAILED', 'PAID'];

// Admin-only status changes after payment: which statuses each target can come from
const STATUS_TRANSITIONS = {
  SHIPPED: ['PAID'],
  DELIVERED: ['SHIPPED'],
};

// Orders in these statuses hold stock in product-service
const HOLDS_STOCK = ['PENDING', 'PAID'];

const toStockItems = (items) =>
  items.map((item) => ({ productId: item.productId, quantity: item.quantity }));

/**
 * Business logic for orders. Dependencies are injected so the service
 * can be unit-tested without a database or other services.
 */
function createOrderService({ prisma, cartClient, productClient, paymentClient, logger = console }) {
  async function loadLine(cartItem, token) {
    let product;
    try {
      product = await productClient.getProduct(cartItem.productId, token);
    } catch (err) {
      if (err.upstreamStatus === 404) {
        throw new AppError(400, `Product ${cartItem.productId} no longer exists`);
      }
      throw err;
    }
    if (product.stock != null && product.stock < cartItem.quantity) {
      throw new AppError(409, `Not enough stock for "${product.name}"`);
    }
    return {
      productId: String(product.id),
      productName: product.name,
      imageUrl: product.imageUrl ?? null,
      unitPrice: Number(product.price), // snapshot of the price at purchase time
      quantity: cartItem.quantity,
    };
  }

  async function releaseStock(order, reason) {
    try {
      await productClient.releaseStock(toStockItems(order.items));
    } catch (err) {
      // Not fatal for the caller: log loudly so stock can be fixed by hand
      logger.error(`Could not release stock for order ${order.id} (${reason}): ${err.message}`);
    }
  }

  async function refundPayment(order) {
    if (!order.paymentId) {
      logger.error(`Order ${order.id} is PAID but has no paymentId; nothing to refund`);
      return;
    }
    await paymentClient.refund(order.paymentId);
  }

  async function createOrder({ userId, token, shipping }) {
    // 1. Validate cart + product information
    const cart = await cartClient.getCart(token);
    const cartItems = cart?.items ?? [];
    if (cartItems.length === 0) throw new AppError(400, 'Cart is empty');

    const lines = await Promise.all(cartItems.map((item) => loadLine(item, token)));

    // Money is summed in minor units to avoid floating point drift
    const totalCents = lines.reduce(
      (sum, l) => sum + Math.round(l.unitPrice * 100) * l.quantity,
      0,
    );
    const totalAmount = (totalCents / 100).toFixed(2);

    // 2. Take the stock (all lines or none). product-service answers 409 when a line is short.
    await productClient.reserveStock(toStockItems(lines));

    // 3. Create the PENDING order. If that fails, give the stock back.
    let order;
    try {
      order = await prisma.order.create({
        data: {
          userId,
          status: 'PENDING',
          totalAmount,
          ...shipping,
          items: {
            create: lines.map((l) => ({ ...l, unitPrice: l.unitPrice.toFixed(2) })),
          },
        },
        include: { items: true },
      });
    } catch (err) {
      await releaseStock({ id: '(not created)', items: lines }, 'order creation failed');
      throw err;
    }

    // 4. Ask payment-service (simulated). Any failure keeps the order, marked PAYMENT_FAILED.
    let paymentId = null;
    let paid = false;
    try {
      const payment = await paymentClient.pay({ orderId: order.id, amount: Number(totalAmount) }, token);
      paymentId = payment?.id != null ? String(payment.id) : null;
      paid = String(payment?.status).toUpperCase() === 'SUCCESS';
    } catch (err) {
      logger.error(`Payment failed for order ${order.id}: ${err.message}`);
    }

    // 5. Update status from the payment result. Conditional, because the user may
    //    have cancelled the PENDING order while the payment was running.
    const { count } = await prisma.order.updateMany({
      where: { id: order.id, status: 'PENDING' },
      data: { status: paid ? 'PAID' : 'PAYMENT_FAILED', paymentId },
    });

    if (count === 0) {
      // Cancelled meanwhile: cancelOrder already gave the stock back. Undo the charge.
      if (paid) {
        await refundPayment({ id: order.id, paymentId }).catch((err) =>
          logger.error(`Could not refund payment ${paymentId} of cancelled order ${order.id}: ${err.message}`),
        );
      }
    } else if (!paid) {
      // A failed payment does not keep stock away from other buyers
      await releaseStock(order, 'payment failed');
    }

    // 6. Empty the cart only when the purchase went through
    if (paid && count > 0) {
      await cartClient.clearCart(token).catch((err) =>
        logger.error(`Could not clear cart for user ${userId}: ${err.message}`),
      );
    }
    return prisma.order.findFirst({ where: { id: order.id }, include: { items: true } });
  }

  async function listOrders({ userId, page, limit, status }) {
    const where = {
      ...(userId ? { userId } : {}),
      ...(status ? { status } : {}),
    };
    const [total, data] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { items: true },
      }),
    ]);
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async function getOrder({ id, userId, role }) {
    const order = await prisma.order.findFirst({
      where: role === 'ADMIN' ? { id } : { id, userId },
      include: { items: true },
    });
    // 404 (not 403) so order ids of other users are not revealed
    if (!order) throw new AppError(404, 'Order not found');
    return order;
  }

  async function cancelOrder({ id, userId, role }) {
    const order = await getOrder({ id, userId, role });
    if (!CANCELLABLE.includes(order.status)) {
      throw new AppError(409, `Orders with status ${order.status} cannot be cancelled`);
    }
    // Conditional update on the status we read: guards against a concurrent change
    const { count } = await prisma.order.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: 'CANCELLED' },
    });
    if (count === 0) throw new AppError(409, 'Order status changed, please retry');

    if (order.status === 'PAID') {
      try {
        await refundPayment(order);
      } catch (err) {
        // Keep the customer's money and the order consistent: undo the cancel
        logger.error(`Refund failed for order ${order.id}: ${err.message}`);
        await prisma.order.updateMany({
          where: { id: order.id, status: 'CANCELLED' },
          data: { status: 'PAID' },
        });
        throw new AppError(502, 'Refund failed, the order was not cancelled. Please try again later');
      }
    }

    if (HOLDS_STOCK.includes(order.status)) {
      await releaseStock(order, 'order cancelled');
    }
    return getOrder({ id, userId, role });
  }

  async function updateStatus({ id, status }) {
    const allowedFrom = STATUS_TRANSITIONS[status];
    if (!allowedFrom) throw new AppError(400, `Status cannot be set to ${status}`);

    const order = await prisma.order.findFirst({ where: { id }, include: { items: true } });
    if (!order) throw new AppError(404, 'Order not found');
    if (!allowedFrom.includes(order.status)) {
      throw new AppError(409, `Cannot change status from ${order.status} to ${status}`);
    }

    const { count } = await prisma.order.updateMany({
      where: { id, status: order.status },
      data: { status },
    });
    if (count === 0) throw new AppError(409, 'Order status changed, please retry');
    return prisma.order.findFirst({ where: { id }, include: { items: true } });
  }

  return { createOrder, listOrders, getOrder, cancelOrder, updateStatus };
}

module.exports = { createOrderService, CANCELLABLE, STATUS_TRANSITIONS };
