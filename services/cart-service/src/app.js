const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { timingSafeEqual } = require('node:crypto');
const { z } = require('zod');
const env = require('./config/env');
const { createCartRouter } = require('./routes/cart.routes');
const { notFound, errorHandler } = require('./middlewares/error');

const checkoutSchema = z.object({
  userId: z.string().uuid(),
  items: z.array(z.object({
    id: z.string().uuid(),
    quantity: z.number().int().positive().max(999),
    updatedAt: z.string().datetime(),
  })).max(100),
});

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

function createApp({ cartService }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors(buildCorsOptions()));
  app.use(express.json());
  if (env.nodeEnv !== 'test') app.use(morgan('dev'));

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'cart-service' }));
  app.use('/api/cart', createCartRouter(cartService));
  app.post('/internal/cart/checkout', async (req, res, next) => {
    const expected = Buffer.from(process.env.INTERNAL_API_KEY || '');
    const actual = Buffer.from(req.get('x-internal-key') || '');
    if (!expected.length || expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      return res.status(401).json({ error: 'Invalid internal API key' });
    }
    const result = checkoutSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: 'Invalid checkout cart snapshot' });
    try {
      await cartService.clearPurchasedItems(result.data.userId, result.data.items);
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
