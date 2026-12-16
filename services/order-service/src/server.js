const env = require('./config/env');

if (!env.jwtSecret) {
  console.error('JWT_SECRET is required (see .env.example)');
  process.exit(1);
}
if (!env.internalApiKey) {
  console.error('INTERNAL_API_KEY is required to reserve stock and refund payments (see .env.example)');
  process.exit(1);
}

const prisma = require('./lib/prisma');
const cartClient = require('./clients/cart.client');
const productClient = require('./clients/product.client');
const paymentClient = require('./clients/payment.client');
const userClient = require('./clients/user.client');
const { createOrderService } = require('./services/order.service');
const { createApp } = require('./app');

const orderService = createOrderService({ prisma, cartClient, productClient, paymentClient, userClient });
const app = createApp({ orderService });

const server = app.listen(env.port, process.env.SERVICE_HOST, () => {
  console.log(`order-service listening on :${env.port}`);
});

let retrying = false;
const retryTimer = setInterval(async () => {
  if (retrying) return;
  retrying = true;
  try {
    await orderService.retryPending();
  } catch {
    console.error('Unable to check pending order operations');
  } finally {
    retrying = false;
  }
}, 10000);
retryTimer.unref();

async function shutdown() {
  clearInterval(retryTimer);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
