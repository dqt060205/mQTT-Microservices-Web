const env = require('../config/env');
const { request } = require('../lib/http');

// Expected: GET /api/products/:id -> { id, name, price, stock, imageUrl? }
const getProduct = (id, token) =>
  request(env.productServiceUrl, `/api/products/${encodeURIComponent(id)}`, { token });

// Internal (X-Internal-Key): POST /internal/products/stock/reserve|release { items: [{ productId, quantity }] }
// reserve is all-or-nothing and answers 409 when any line is short.
const reserveStock = (items) =>
  request(env.productServiceUrl, '/internal/products/stock/reserve', {
    method: 'POST',
    internal: true,
    body: { items },
  });

const releaseStock = (items) =>
  request(env.productServiceUrl, '/internal/products/stock/release', {
    method: 'POST',
    internal: true,
    body: { items },
  });

module.exports = { getProduct, reserveStock, releaseStock };
