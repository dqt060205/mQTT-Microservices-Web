const env = require('../config/env');
const { request } = require('../lib/http');

// Expected: POST /api/payments { orderId, amount } -> { id, status: "SUCCESS" | "FAILED" }
const pay = ({ orderId, amount }, token) =>
  request(env.paymentServiceUrl, '/api/payments', {
    method: 'POST',
    token,
    body: { orderId, amount },
  });

// Internal (X-Internal-Key): POST /internal/payments/:id/refund -> { id, status: "REFUNDED" }
// Safe to repeat: an already refunded payment is returned as is.
const refund = (paymentId) =>
  request(env.paymentServiceUrl, `/internal/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: 'POST',
    internal: true,
  });

module.exports = { pay, refund };
