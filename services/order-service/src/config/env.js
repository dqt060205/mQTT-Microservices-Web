require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT) || 3004,
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET,
  cartServiceUrl: process.env.CART_SERVICE_URL || 'http://localhost:3003',
  userServiceUrl: process.env.USER_SERVICE_URL || 'http://localhost:3001',
  productServiceUrl: process.env.PRODUCT_SERVICE_URL || 'http://localhost:3002',
  paymentServiceUrl: process.env.PAYMENT_SERVICE_URL || 'http://localhost:3005',
  // Shared secret for /internal calls to product-service (stock) and payment-service (refund)
  internalApiKey: process.env.INTERNAL_API_KEY || '',
  requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS) || 5000,
};
