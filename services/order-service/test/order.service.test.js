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

function setup({ cartItems, getCart, pay, refund, reserveStock, getProfile, confirmStock } = {}) {
  const prisma = createFakePrisma();
  const state = { cartCleared: 0, reserved: [], released: [], refunded: [] };
  const service = createOrderService({
    prisma,
    userClient: {
      getProfile: getProfile ?? (async (token) => ({
        id: token === 'u2' ? 'u2' : 'u1', fullName: shipping.shippingName,
        phone: shipping.shippingPhone, shippingAddress: shipping.shippingAddress,
      })),
    },
    cartClient: {
      getCart: getCart ?? (async () => ({ items: cartItems ?? [] })),
      clearCart: async () => { state.cartCleared += 1; },
    },
    productClient: {
      getProduct: async (id) => {
        if (!PRODUCTS[id]) throw Object.assign(new Error('not found'), { upstreamStatus: 404 });
        return PRODUCTS[id];
      },
      reserveStock: reserveStock ?? (async (items) => { state.reserved.push(items); }),
      confirmStock: confirmStock ?? (async () => {}),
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

test('requires a complete profile before creating an order or reserving stock', async () => {
  const { service, prisma, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    getProfile: async () => ({ id: 'u1', fullName: 'Demo', phone: '0901234567' }),
  });
  await assert.rejects(create(service), { status: 409 });
  assert.equal(prisma.orders.length, 0);
  assert.equal(state.reserved.length, 0);
});

test('COD snapshots the profile, skips Payment Service and collects only on delivery', async () => {
  let paymentCalls = 0;
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    pay: async () => { paymentCalls++; },
  });
  const args = { userId: 'u1', token: 't', paymentMethod: 'COD', checkoutKey: 'cod-key', shipping: { shippingName: 'Ignored' } };
  const order = await service.createOrder(args);
  assert.equal(order.shippingName, shipping.shippingName);
  assert.equal(order.shippingPhone, shipping.shippingPhone);
  assert.equal(order.shippingAddress, shipping.shippingAddress);
  assert.equal(order.status, 'AWAITING_APPROVAL');
  assert.equal(order.paymentStatus, 'PENDING');
  assert.equal(order.paymentId, null);
  assert.equal((await service.createOrder(args)).id, order.id);
  await assert.rejects(service.createOrder({ ...args, paymentMethod: 'ONLINE' }), { status: 409 });
  const setStatus = (status) => service.updateStatus({ id: order.id, status, userId: 'admin' });
  await assert.rejects(setStatus('SHIPPED'), { status: 409 });
  assert.equal((await setStatus('APPROVED')).paymentStatus, 'PENDING');
  await setStatus('SHIPPED');
  const delivered = await setStatus('DELIVERED');
  assert.equal(delivered.paymentStatus, 'SUCCESS');
  assert.ok(delivered.completedAt);
  assert.equal(state.cartCleared, 1);
  assert.equal(paymentCalls, 0);
});

test('a rejected COD order releases stock once and never calls refund', async () => {
  const { service, state } = setup({ cartItems: [{ productId: 'p1', quantity: 1 }] });
  const order = await service.createOrder({ userId: 'u1', token: 't', paymentMethod: 'COD' });
  const reject = () => service.cancelOrder({ id: order.id, role: 'ADMIN', userId: 'admin', reject: true, reason: 'Demo' });
  assert.equal((await reject()).paymentStatus, 'CANCELLED');
  assert.equal((await reject()).status, 'REJECTED');
  assert.equal(state.released.length, 1);
  assert.equal(state.refunded.length, 0);
});

test('approval resumes after a temporary inventory error and blocks competing cancellation', async () => {
  let inventoryAvailable = false;
  const { service } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    confirmStock: async () => { if (!inventoryAvailable) throw new Error('Temporary error'); },
  });
  const order = await service.createOrder({ userId: 'u1', token: 't', paymentMethod: 'COD' });
  await assert.rejects(service.updateStatus({ id: order.id, status: 'APPROVED', userId: 'admin' }), { status: 502 });
  await assert.rejects(service.cancelOrder({ id: order.id, userId: 'u1', role: 'USER' }), { status: 409 });
  inventoryAvailable = true;
  await service.retryPending();
  assert.equal((await service.getOrder({ id: order.id, userId: 'u1' })).status, 'APPROVED');
});

test('a Sandbox order keeps the cart and reservation until Payment confirms', async () => {
  const url = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
  let status = 'PENDING';
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    pay: async () => ({ id: 'pay-sandbox', status, ...(status === 'PENDING' ? { paymentUrl: url } : {}) }),
  });

  const order = await create(service);
  assert.equal(order.status, 'PENDING');
  assert.equal(order.paymentId, 'pay-sandbox');
  assert.equal(order.paymentUrl, url);
  assert.equal(state.cartCleared, 0);
  assert.equal(state.reserved.length, 1);
  await service.retryPending();
  assert.equal((await service.getOrder({ id: order.id, userId: 'u1' })).status, 'PENDING');

  status = 'SUCCESS';
  await service.retryPending();
  assert.equal((await service.getOrder({ id: order.id, userId: 'u1' })).status, 'PAID');
  assert.equal(state.cartCleared, 1);
  assert.equal(state.reserved.length, 1);
});

test('an expired Sandbox checkout is cancelled and releases stock once without clearing the cart', async () => {
  let expired = false;
  const { service, state } = setup({
    cartItems: [{ productId: 'p1', quantity: 1 }],
    pay: async () => expired ? { id: 'pay-1', status: 'FAILED', failureReason: 'VNPAY_EXPIRED' } :
      { id: 'pay-1', status: 'PENDING' },
  });
  const order = await create(service);
  expired = true;
  await service.retryPending();
  await service.retryPending();
  const result = await service.getOrder({ id: order.id, userId: 'u1' });
  assert.equal(result.status, 'CANCELLED');
  assert.equal(result.operation, null);
  assert.equal(state.released.length, 1);
  assert.equal(state.cartCleared, 0);
  assert.equal(state.refunded.length, 0);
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

test('reuses an active checkout across different keys and cart row order', async () => {
  const updatedAt = '2026-12-16T06:00:00.000Z';
  const items = [
    { id: 'cart-line-1', productId: 'p1', quantity: 1, updatedAt },
    { id: 'cart-line-2', productId: 'p2', quantity: 1, updatedAt },
  ];
  const { service, prisma, state } = setup({
    getCart: async () => ({ items }),
    pay: async () => ({ id: 'pending-payment', status: 'PENDING' }),
  });
  const args = { userId: 'u1', token: 't', shipping };
  const first = await service.createOrder({ ...args, checkoutKey: 'first' });
  items.reverse();
  const second = await service.createOrder({ ...args, checkoutKey: 'second', paymentMethod: 'COD' });
  assert.equal(second.id, first.id);
  assert.equal(second.paymentMethod, 'ONLINE');
  assert.equal(prisma.orders.length, 1);
  assert.equal(state.reserved.length, 1);
  await assert.rejects(service.createOrder({ ...args, checkoutKey: 'first', paymentMethod: 'COD' }), { status: 409 });
});

test('allows a new checkout after failure or when the cart changes', async () => {
  const items = [{ id: 'line', productId: 'p1', quantity: 1, updatedAt: '2026-12-16T06:00:00.000Z' }];
  let paymentStatus = 'FAILED';
  const { service } = setup({ getCart: async () => ({ items }), pay: async () => ({ id: 'pay-1', status: paymentStatus }) });
  const args = { userId: 'u1', token: 't', shipping };
  const first = await service.createOrder({ ...args, checkoutKey: 'first' });
  assert.equal(first.status, 'PAYMENT_FAILED');
  paymentStatus = 'PENDING';
  const second = await service.createOrder({ ...args, checkoutKey: 'second' });
  assert.notEqual(second.id, first.id);
  items[0] = { ...items[0], quantity: 2 };
  const third = await service.createOrder({ ...args, checkoutKey: 'third' });
  assert.notEqual(third.id, second.id);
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
  await service.createOrder({ userId: 'u2', token: 'u2', shipping });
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
