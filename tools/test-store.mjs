import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = new URL(process.env.TEST_API_URL || 'http://127.0.0.1:8080/api');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) {
  throw new Error('Run this test with an isolated local database.');
}
const { TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD } = process.env;
if (!TEST_ADMIN_EMAIL || !TEST_ADMIN_PASSWORD) throw new Error('Set the isolated test admin credentials.');

async function request(path, { method = 'GET', token, body, status = 200, key } = {}) {
  const response = await fetch(base.href.replace(/\/$/, '') + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  assert.equal(response.status, status, `${method} ${path} (${data?.message ?? data?.error?.message ?? ''})`);
  return data;
}

const suffix = randomUUID();
const admin = (await request('/users/login', {
  method: 'POST', body: { email: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASSWORD },
})).data.token;
async function makeUser(label) {
  return (await request('/users/register', {
    method: 'POST', status: 201,
    body: { fullName: `Test ${label}`, email: `test-${label}-${suffix}@example.test`, password: randomUUID() },
  })).data.token;
}
const [a, b] = await Promise.all([makeUser('a'), makeUser('b')]);
const category = await request('/categories', { method: 'POST', token: admin, body: { name: `Test ${suffix}` }, status: 201 });
const product = await request('/products', {
  method: 'POST', token: admin, body: { name: `Test board ${suffix}`, sku: suffix, price: 125000, stock: 1, categoryId: category.id }, status: 201,
});
const id = product.id;
await request(`/categories/${category.id}`, { method: 'DELETE', token: admin, status: 409 });
await request('/orders/all', { token: a, status: 403 });
await request(`/products/${id}/reviews`, { method: 'POST', token: a, body: { rating: 4, content: 'Test' }, status: 403 });

async function cart(token) {
  return request('/cart/items', { method: 'POST', token, body: { productId: id, quantity: 1 } });
}
await cart(a);
await request('/cart/items', { method: 'POST', token: a, body: { productId: id, quantity: 1 }, status: 409 });
await cart(b);
const keyA = randomUUID();
const keyB = randomUUID();
const race = await Promise.allSettled([a, b].map((token, index) => request('/orders', {
  token, method: 'POST', body: {}, key: [keyA, keyB][index], status: 201,
})));
assert.equal(race.filter((result) => result.status === 'fulfilled').length, 1,
  race.filter((result) => result.status === 'rejected').map((result) => result.reason.message).join(' | '));
assert.match(race.find((result) => result.status === 'rejected').reason.message, /409/);
const winner = race.findIndex((result) => result.status === 'fulfilled');
const owner = [a, b][winner];
const other = [b, a][winner];
const order = race[winner].value;
const orderPath = `/orders/${order.id}`;
assert.equal(order.status, 'PAID');
assert.equal(order.paymentStatus, 'SUCCESS');
assert.equal((await request(`/products/${id}`)).stock, 0);
assert.equal((await request('/orders', { method: 'POST', token: owner, key: [keyA, keyB][winner], body: {}, status: 201 })).id, order.id);
await request(orderPath, { token: other, status: 404 });
await request(`${orderPath}/status`, { method: 'PATCH', token: owner, body: { status: 'APPROVED' }, status: 403 });
await request(`${orderPath}/status`, { method: 'PATCH', token: admin, body: { status: 'DELIVERED' }, status: 409 });
for (const status of ['APPROVED', 'APPROVED', 'PROCESSING', 'SHIPPED', 'DELIVERED']) {
  const updated = await request(`${orderPath}/status`, { method: 'PATCH', token: admin, body: { status } });
  assert.equal(updated.status, status);
}
assert.deepEqual((await request(orderPath, { token: owner })).history.map(({ status }) => status),
  ['PENDING', 'PAID', 'APPROVED', 'PROCESSING', 'SHIPPED', 'DELIVERED']);
assert.equal((await request(`/products/${id}`)).stock, 0);

const reviewPath = `/products/${id}/reviews`;
await request(reviewPath, { method: 'POST', token: owner, body: { rating: 5, content: 'Điểm thử nghiệm' }, status: 201 });
await request(reviewPath, { method: 'POST', token: owner, body: { rating: 5, content: 'Lượt đánh giá trùng' }, status: 409 });
await request(`${reviewPath}/mine`, { method: 'PATCH', token: other, body: { rating: 4, content: 'Thử quyền sở hữu' }, status: 404 });
const reviewText = '<b>Điểm đã cập nhật</b>';
await request(`${reviewPath}/mine`, { method: 'PATCH', token: owner, body: { rating: 3, content: reviewText }, status: 204 });
let reviews = await request(reviewPath);
assert.equal(reviews.count, 1);
assert.equal(reviews.average, 3);
assert.equal(reviews.distribution[3], 1);
assert.equal(reviews.items[0].content, reviewText);
assert.equal('userId' in reviews.items[0], false);
await request(`/products/admin/reviews/${reviews.items[0].id}`, {
  method: 'PATCH', token: admin, body: { status: 'HIDDEN', reason: 'Kiểm thử thao tác kiểm duyệt' }, status: 204,
});
reviews = await request(reviewPath);
assert.equal(reviews.count, 0);

await request(`/products/${id}/inventory`, { method: 'POST', token: admin, body: { delta: 2, reason: 'Nhập kho để kiểm thử' } });
const next = await request('/orders', { token: other, method: 'POST', body: {}, key: randomUUID(), status: 201 });
assert.equal(next.status, 'PAID');
for (let retry = 0; retry < 2; retry++) {
  const rejected = await request(`/orders/${next.id}/reject`, { method: 'PATCH', token: admin, body: { reason: 'Ca kiểm thử hoàn kho' } });
  assert.equal(rejected.status, 'REJECTED');
  assert.equal(rejected.paymentStatus, 'REFUNDED');
}
assert.equal((await request(`/products/${id}`)).stock, 2);
const history = await request(`/products/${id}/inventory`, { token: admin });
assert.equal(history.items.filter((row) => row.orderId === next.id && row.reason === 'ORDER_RELEASED').length, 1);

const [year, month] = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7).split('-');
const report = await request(`/orders/report?year=${year}&month=${month}`, { token: admin });
assert.ok(report.top.some((row) => row.productId === id && row.quantity === 1));
assert.ok(Number(report.revenue) >= 125000);
await request(`/products/${id}`, { method: 'DELETE', token: admin, status: 204 });
await request(`/products/${id}`, { status: 404 });
assert.equal((await request(orderPath, { token: owner })).items[0].unitPrice, 125000);

console.log('Store integration passed: checkout race, idempotency, admin transitions, reviews, refunds, stock history and revenue.');
