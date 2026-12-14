const env = require('../config/env');
const { request } = require('../lib/http');

// Expected: GET /api/products/:id -> { id, name, price, stock, imageUrl? }
const getProduct = (id, token) =>
  request(env.productServiceUrl, `/api/products/${encodeURIComponent(id)}`, { token });

// Internal (X-Internal-Key): POST /internal/products/stock/reserve|release { items: [{ productId, quantity }] }
// reserve is all-or-nothing and answers 409 when any line is short.
const reserveStock = (items, orderId) =>
  request(env.productServiceUrl, '/internal/products/stock/reserve', {
    method: 'POST',
    internal: true,
    body: { items, orderId },
  });

const releaseStock = (items, orderId, legacy = false) =>
  request(env.productServiceUrl, '/internal/products/stock/release', {
    method: 'POST',
    internal: true,
    body: { items, orderId, legacy },
  });

const confirmStock = (orderId) =>
  request(env.productServiceUrl, '/internal/products/stock/confirm', {
    method: 'POST',
    internal: true,
    body: { orderId },
  });

module.exports = { getProduct, reserveStock, releaseStock, confirmStock };
