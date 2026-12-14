process.env.JWT_SECRET = 'test-secret';
process.env.NODE_ENV = 'test';
process.env.INTERNAL_API_KEY = 'internal-test-key';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');
const { createProductService } = require('../src/services/product.service');

const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';
const ORDER = '33333333-3333-4333-8333-333333333333';
const KEY = { 'X-Internal-Key': 'internal-test-key' };

// In-memory stand-in for the Prisma calls used by reserveStock / releaseStock.
// $transaction works on a copy and only commits it when the callback succeeds.
function createFakePrisma(initial) {
  let stock = { ...initial };
  const names = { [P1]: 'ESP32', [P2]: 'DHT22' };
  let reservations = {};
  const client = (store, holds) => ({
    inventoryReservation: {
      async createMany({ data: [value] }) {
        if (holds[value.orderId]) return { count: 0 };
        holds[value.orderId] = structuredClone(value);
        return { count: 1 };
      },
      async findUnique({ where }) { return holds[where.orderId] ?? null; },
      async updateMany({ where, data }) {
        const row = holds[where.orderId];
        if (!row || !where.status.in.includes(row.status)) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
    },
    inventoryTransaction: { async create() {} },
    product: {
      async updateMany({ where, data }) {
        if (!(where.id in store)) return { count: 0 };
        if (where.stock && store[where.id] < where.stock.gte) return { count: 0 };
        if (data.stock.increment) store[where.id] += data.stock.increment;
        return { count: 1 };
      },
      async findUnique({ where }) {
        return where.id in store ? { id: where.id, name: names[where.id], stock: store[where.id], isActive: true } : null;
      },
    },
  });
  return {
    get stock() { return stock; },
    async $transaction(fn) {
      const draft = { ...stock };
      const holds = structuredClone(reservations);
      const result = await fn(client(draft, holds));
      stock = draft;
      reservations = holds;
      return result;
    },
  };
}

test('reserveStock takes stock for every line', async () => {
  const prisma = createFakePrisma({ [P1]: 5, [P2]: 3 });
  const service = createProductService({ prisma });
  await service.reserveStock([
    { productId: P1, quantity: 2 },
    { productId: P2, quantity: 1 },
    { productId: P1, quantity: 1 },
  ], ORDER);
  assert.deepEqual(prisma.stock, { [P1]: 2, [P2]: 2 });
});

test('reserveStock is all-or-nothing when one line is short', async () => {
  const prisma = createFakePrisma({ [P1]: 5, [P2]: 1 });
  const service = createProductService({ prisma });
  await assert.rejects(
    service.reserveStock([{ productId: P1, quantity: 2 }, { productId: P2, quantity: 2 }], ORDER),
    { status: 409, message: /DHT22/ },
  );
  assert.deepEqual(prisma.stock, { [P1]: 5, [P2]: 1 });
});

test('reserveStock reports a missing product as 404', async () => {
  const prisma = createFakePrisma({ [P1]: 5 });
  const service = createProductService({ prisma });
  await assert.rejects(service.reserveStock([{ productId: P2, quantity: 1 }], ORDER), { status: 404 });
});

test('releaseStock gives stock back', async () => {
  const prisma = createFakePrisma({ [P1]: 3 });
  const service = createProductService({ prisma });
  const items = [{ productId: P1, quantity: 3 }];
  await service.reserveStock(items, ORDER);
  await service.reserveStock(items, ORDER);
  assert.equal(prisma.stock[P1], 0);
  await service.releaseStock(items, ORDER);
  await service.releaseStock(items, ORDER);
  assert.deepEqual(prisma.stock, { [P1]: 3 });
});

function buildApp() {
  const calls = {};
  const productService = {
    reserveStock: async (items) => { calls.reserve = items; },
    releaseStock: async (items) => { calls.release = items; },
  };
  const app = createApp({ productService, categoryService: {} });
  return { app, calls };
}

test('internal stock routes require the internal key', async () => {
  const { app, calls } = buildApp();
  const body = { orderId: ORDER, items: [{ productId: P1, quantity: 1 }] };
  await request(app).post('/internal/products/stock/reserve').send(body).expect(401);
  await request(app)
    .post('/internal/products/stock/reserve')
    .set('X-Internal-Key', 'wrong-key-wrong-key')
    .send(body)
    .expect(401);
  assert.equal(calls.reserve, undefined);
});

test('internal reserve and release call the service', async () => {
  const { app, calls } = buildApp();
  const body = { orderId: ORDER, items: [{ productId: P1, quantity: 2 }] };
  await request(app).post('/internal/products/stock/reserve').set(KEY).send(body).expect(204);
  await request(app).post('/internal/products/stock/release').set(KEY).send(body).expect(204);
  assert.deepEqual(calls.reserve, body.items);
  assert.deepEqual(calls.release, body.items);
});

test('internal reserve validates the body', async () => {
  const { app } = buildApp();
  await request(app)
    .post('/internal/products/stock/reserve')
    .set(KEY)
    .send({ items: [{ productId: 'not-a-uuid', quantity: 0 }] })
    .expect(400);
});
