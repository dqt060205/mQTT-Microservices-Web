const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { createTutorialRouter } = require('./routes/tutorial.routes');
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

function createApp({ tutorialService, prisma }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: '1mb' }));
  if (env.nodeEnv !== 'test') app.use(morgan('dev'));

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'tutorial-service' }));
  app.get('/ready', async (req, res, next) => {
    try {
      if (!prisma) throw new Error('Database client is unavailable');
      await prisma.$queryRawUnsafe('SELECT 1');
      res.json({ status: 'ready', service: 'tutorial-service' });
    } catch (err) {
      next(err);
    }
  });
  app.use('/api/tutorials', createTutorialRouter(tutorialService));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
