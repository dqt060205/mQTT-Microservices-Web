import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import userRoutes from './routes/user.routes.js';
import prisma from './config/prisma.js';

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
    }
  };
}

const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      service: 'user-service',
      version: '1.0.0'
    }
  });
});

app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'user-service'
  });
});

app.get('/ready', async (_req, res) => {
  await prisma.$queryRawUnsafe('SELECT 1');
  res.status(200).json({
    status: 'ready',
    service: 'user-service'
  });
});

app.use('/api/users', userRoutes);

app.use((err, req, res, next) => {
  if (err.code === 'P2002') return res.status(409).json({ success: false, error: { code: 'USER_EXISTS', message: 'An account with this email already exists' } });
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(err.status).json({ success: false, error: { code: 'INVALID_BODY', message: 'Invalid request body' } });
  }
  console.error('User request failed:', err.code ?? err.name);
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Something went wrong'
    }
  });
});

export default app;
