const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createOrderService } = require('../src/services/order.service');
const { createFakePrisma } = require('./helpers');

const shipping = {
  shippingName: 'Nguyen Van A',
  shippingPhone: '0901234567',
  shippingAddress: '1 Dai Co Viet, Hanoi',
};

const PRODUCTS = {
  p1: { id: 'p1', name: 'ESP32 DevKit', price: 189000, stock: 10 },
  p2: { id: 'p2', name: 'DHT22', price: 79000.5, stock: 1 },
};

function setup({ cartItems, pay, refund, reserveStock } = {}) {
  const prisma = createFakePrisma();
  const state = { cartCleared: 0, reserved: [], released: [], refunded: [] };
  const service = createOrderService({
    prisma,
    cartClient: {
      getCart: async () => ({ items: cartItems ?? [] }),
      clearCart: async () => { state.cartCleared += 1; },
    },
    productClient: {
      getProduct: async (id) => {
        if (!PRODUCTS[id]) throw Object.assign(new Error('not found'), { upstreamStatus: 404 });
        return PRODUCTS[id];
      },
      reserveStock: reserveStock ?? (async (items) => { state.reserved.push(items); }),
      confirmStock: async () => {},
      releaseStock: async (items) => { state.released.push(items); },
    },
    paymentClient: {
      pay: pay ?? (async () => ({ id: 'pay-1', status: 'SUCCESS' })),
      refund: refund ?? (async (id) => { state.refunded.push(id); return { id, status: 'REFUNDED' }; }),
    },
    logger: { error() {} },
  });
  return { service, prisma, state };
}

const create = (service) => service.createOrder({ userId: 'u1', token: 't', shipping });

test('creates a PAID order with price snapshot and clears the cart', async () => {
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 2 }, { productId: 'p2', quantity: 1 }],
  });
  const order = await create(service);
  assert.equal(order.status, 'PAID');
  assert.equal(order.paymentId, 'pay-1');
  assert.equal(order.totalAmount, '457000.50'); // 2 * 189000 + 79000.5
  assert.equal(order.items.length, 2);
  assert.equal(order.items[0].unitPrice, '189000.00');
  assert.equal(state.cartCleared, 1);
});

test('rejects an empty cart', async () => {
  const { service } = setup({ cartItems: [] });
  await assert.rejects(create(service), { status: 400 });
});

test('rejects when stock is insufficient', async () => {
  const { service, prisma } = setup({ cartItems: [{ productId: 'p2', quantity: 5 }] });
  await assert.rejects(create(service), { status: 409 });
  assert.equal(prisma.orders.length, 0);
});

test('rejects unknown products', async () => {
  const { service } = setup({ cartItems: [{ productId: 'nope', quantity: 1 }] });
  await assert.rejects(create(service), { status: 400 });
});

test('keeps the order as PAYMENT_FAILED when payment is declined', async () => {
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    pay: async () => ({ id: 'pay-2', status: 'FAILED' }),
  });
  const order = await create(service);
  assert.equal(order.status, 'PAYMENT_FAILED');
  assert.equal(state.cartCleared, 0);
});

test('keeps a durable pending payment when Payment Service is down', async () => {
  const { service } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    pay: async () => { throw new Error('ECONNREFUSED'); },
  });
  const order = await create(service);
  assert.equal(order.status, 'PENDING');
  assert.equal(order.operation, 'PAY');
});

test('cancels an eligible order', async () => {
  const { service } = setup({ cartItems: [{ productId: 'p1', quantity: 1 }] });
  const { id } = await create(service);
  const cancelled = await service.cancelOrder({ id, userId: 'u1', role: 'USER' });
  assert.equal(cancelled.status, 'CANCELLED');
});

test('refuses to cancel a shipped order', async () => {
  const { service, prisma } = setup({ cartItems: [{ productId: 'p1', quantity: 1 }] });
  const { id } = await create(service);
  prisma.orders[0].status = 'SHIPPED';
  await assert.rejects(service.cancelOrder({ id, userId: 'u1', role: 'USER' }), { status: 409 });
});

test("hides other users' orders", async () => {
  const { service } = setup({ cartItems: [{ productId: 'p1', quantity: 1 }] });
  const { id } = await create(service);
  await assert.rejects(service.getOrder({ id, userId: 'u2', role: 'USER' }), { status: 404 });
  assert.ok(await service.getOrder({ id, userId: 'u2', role: 'ADMIN' }));
});

// --- stock -------------------------------------------------------------------

test('reserves stock for every line when the order is placed', async () => {
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 2 }, { productId: 'p2', quantity: 1 }],
  });
  await create(service);
  assert.deepEqual(state.reserved, [[{ productId: 'p1', quantity: 2 }, { productId: 'p2', quantity: 1 }]]);
  assert.deepEqual(state.released, []);
});

test('records an idempotent rejection when Product Service refuses to reserve', async () => {
  const { service, prisma } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    reserveStock: async () => { throw Object.assign(new Error('Not enough stock for "ESP32 DevKit"'), { status: 409 }); },
  });
  await assert.rejects(create(service), { status: 409 });
  assert.equal(prisma.orders[0].status, 'REJECTED');
});

test('gives stock back when the payment fails', async () => {
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 3 }],
    pay: async () => ({ id: 'pay-2', status: 'FAILED' }),
  });
  const order = await create(service);
  assert.equal(order.status, 'PAYMENT_FAILED');
  assert.deepEqual(state.released, [[{ productId: 'p1', quantity: 3 }]]);
});

// --- cancel and refund -------------------------------------------------------

test('cancelling a PAID order refunds it and gives the stock back', async () => {
  const { service, state } = setup({ cartItems: [{ productId: 'p1', quantity: 2 }] });
  const { id } = await create(service);
  const cancelled = await service.cancelOrder({ id, userId: 'u1', role: 'USER' });
  assert.equal(cancelled.status, 'CANCELLED');
  assert.deepEqual(state.refunded, ['pay-1']);
  assert.deepEqual(state.released, [[{ productId: 'p1', quantity: 2 }]]);
});

test('keeps the order PAID when the refund fails', async () => {
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    refund: async () => { throw new Error('payment-service down'); },
  });
  const { id } = await create(service);
  await assert.rejects(service.cancelOrder({ id, userId: 'u1', role: 'USER' }), { status: 502 });
  assert.equal((await service.getOrder({ id, userId: 'u1', role: 'USER' })).status, 'PAID');
  assert.deepEqual(state.released, []);
});

test('cancelling a PAYMENT_FAILED order neither refunds nor releases stock twice', async () => {
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    pay: async () => ({ id: 'pay-2', status: 'FAILED' }),
  });
  const { id } = await create(service);
  await service.cancelOrder({ id, userId: 'u1', role: 'USER' });
  assert.deepEqual(state.refunded, []);
  assert.equal(state.released.length, 1); // only the release from the failed payment
});

test('retries an uncertain payment with the same order id', async () => {
  const keys = [];
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    pay: async ({ orderId }) => {
      keys.push(orderId);
      if (keys.length === 1) throw new Error('temporary failure');
      return { id: 'pay-9', status: 'SUCCESS' };
    },
  });
  const args = { userId: 'u1', shipping, checkoutKey: 'test-checkout' };
  const pending = await service.createOrder(args);
  assert.equal(pending.operation, 'PAY');
  const retry = await service.createOrder(args);
  assert.equal(retry.id, pending.id);
  assert.equal(retry.status, 'PAID');
  assert.deepEqual(keys, [pending.id, pending.id]);
  assert.equal(state.reserved.length, 1);
});

test('an admin can cancel any order', async () => {
  const { service } = setup({ cartItems: [{ productId: 'p1', quantity: 1 }] });
  const { id } = await create(service);
  const cancelled = await service.cancelOrder({ id, userId: 'admin-1', role: 'ADMIN' });
  assert.equal(cancelled.status, 'CANCELLED');
});

// --- admin -------------------------------------------------------------------

test('admin list returns every user\'s orders, filtered by user and status', async () => {
  const { service } = setup({ cartItems: [{ productId: 'p1', quantity: 1 }] });
  await service.createOrder({ userId: 'u1', token: 't', shipping });
  await service.createOrder({ userId: 'u2', token: 't', shipping });
  const all = await service.listOrders({ page: 1, limit: 10 });
  assert.equal(all.pagination.total, 2);
  const onlyU2 = await service.listOrders({ page: 1, limit: 10, userId: 'u2' });
  assert.deepEqual(onlyU2.data.map((o) => o.userId), ['u2']);
  const cancelled = await service.listOrders({ page: 1, limit: 10, status: 'CANCELLED' });
  assert.equal(cancelled.pagination.total, 0);
});

test('admin moves an order PAID -> APPROVED -> SHIPPED -> DELIVERED', async () => {
  const { service } = setup({ cartItems: [{ productId: 'p1', quantity: 1 }] });
  const { id } = await create(service);
  await assert.rejects(service.updateStatus({ id, status: 'SHIPPED' }), { status: 409 });
  await service.updateStatus({ id, status: 'APPROVED' });
  assert.equal((await service.updateStatus({ id, status: 'SHIPPED' })).status, 'SHIPPED');
  const delivered = await service.updateStatus({ id, status: 'DELIVERED' });
  assert.equal(delivered.status, 'DELIVERED');
  assert.ok(delivered.completedAt);
  assert.deepEqual(delivered.history.map(({ status }) => status), ['PENDING', 'PAID', 'APPROVED', 'SHIPPED', 'DELIVERED']);
});

test('refuses status changes that skip a step', async () => {
  const { service } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    pay: async () => ({ id: 'pay-2', status: 'FAILED' }),
  });
  const { id } = await create(service);
  await assert.rejects(service.updateStatus({ id, status: 'SHIPPED' }), { status: 409 });
  await assert.rejects(service.updateStatus({ id: 'missing', status: 'SHIPPED' }), { status: 404 });
});
