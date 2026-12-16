const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const prisma = require('./lib/prisma');
const { createProductRouter } = require('./routes/product.routes');
const { createCategoryRouter } = require('./routes/category.routes');
const { createInternalRouter } = require('./routes/internal.routes');
const { createReviewRouter } = require('./routes/review.routes');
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

function createApp({ productService, categoryService, reviewService }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: '160kb' }));
  if (env.nodeEnv !== 'test') app.use(morgan('dev'));

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'product-service' }));
  app.get('/ready', async (req, res, next) => {
    try {
      await prisma.$queryRawUnsafe('SELECT 1');
      res.json({ status: 'ready', service: 'product-service' });
    } catch (err) {
      next(err);
    }
  });

  if (reviewService) app.use('/api/products', createReviewRouter(reviewService));
  app.use('/api/products', createProductRouter(productService));
  app.use('/api/categories', createCategoryRouter(categoryService));
  app.use('/internal', createInternalRouter(productService));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
