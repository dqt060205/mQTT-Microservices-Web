const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { timingSafeEqual } = require('node:crypto');
const { z } = require('zod');
const env = require('./config/env');
const { createOrderRouter } = require('./routes/order.routes');
const { notFound, errorHandler } = require('./middlewares/error');

function buildCorsOptions() {
  const configured = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:8081,http://localhost:3000').trim();
  if (configured === '*') {
    return { origin: '*', credentials: false };
  }
  const allowedOrigins = configured.split(',').map((o) => o.trim()).filter(Boolean);
  return {
    credentials: true,
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  };
}

function createApp({ orderService }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors(buildCorsOptions()));
  app.use(express.json());
  if (env.nodeEnv !== 'test') app.use(morgan('dev'));

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'order-service' }));
  app.use('/api/orders', createOrderRouter(orderService));
  app.get('/internal/orders/purchase', async (req, res, next) => {
    const expected = Buffer.from(env.internalApiKey);
    const actual = Buffer.from(req.get('x-internal-key') || '');
    if (!expected.length || expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      return res.status(401).json({ message: 'Invalid internal API key' });
    }
    try {
      const uuid = z.string().uuid();
      const { userId, productId } = z.object({ userId: uuid, productId: uuid }).parse(req.query);
      res.json({ verified: await orderService.verifiedPurchase(userId, productId) });
    } catch (error) {
      next(error);
    }
  });

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
