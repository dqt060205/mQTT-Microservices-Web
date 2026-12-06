import cors from 'cors';
import { config } from '../config/env.js';

export function getAllowedOrigins() {
  const originSetting = config.corsOrigin.trim();
  if (!originSetting || originSetting === '*') {
    return [];
  }
  return originSetting
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export function buildCorsMiddleware() {
  const originSetting = config.corsOrigin.trim();

  const standardAllowedHeaders = [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Idempotency-Key',
    'X-Request-Id',
  ];

  // Không bao giờ mở wildcard '*' kèm credentials: true
  if (originSetting === '*') {
    return cors({
      origin: '*',
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: standardAllowedHeaders,
    });
  }

  const allowedOrigins = getAllowedOrigins();

  return cors({
    origin: (origin, callback) => {
      // Cho phép request không mang Origin (curl, mobile app, service-to-service)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: standardAllowedHeaders,
  });
}
