const env = require('../config/env');
const { request } = require('../lib/http');

// Expected: GET /api/cart -> { items: [{ id, productId, quantity }] }
const getCart = (token) => request(env.cartServiceUrl, '/api/cart', { token });

const clearCart = (userId, items) =>
  request(env.cartServiceUrl, '/internal/cart/checkout', {
    method: 'POST',
    internal: true,
    body: { userId, items },
  });

module.exports = { getCart, clearCart };
