import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config/env.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { buildCorsMiddleware } from './middleware/cors.js';
import { rateLimiter, authRateLimiter } from './middleware/rate-limiter.js';
import { verifyCsrfOrigin, blockPublicPaymentCreate, limitQueryString } from './middleware/security.js';
import { notFoundHandler, errorHandler } from './middleware/error-handler.js';
import { createServiceProxy } from './services/proxy.js';
import gatewayRoutes from './routes/gateway.routes.js';

// VNPAY puts the signed transaction data in the callback query string.
morgan.token('url', (req) => /^\/(?:api\/)?payments\/vnpay\/(?:ipn|return)\/?$/i.test(req.path)
  ? req.path : (req.originalUrl || req.url));

export function createApp() {
  const app = express();

  // Cấu hình trust proxy khi đứng sau reverse proxy (nginx / Caddy / Cloudflare)
  if (config.trustProxy !== false) {
    app.set('trust proxy', config.trustProxy);
  }

  // Tắt header X-Powered-By để bảo mật
  app.disable('x-powered-by');

  // Gắn Request ID cho mỗi yêu cầu để phục vụ phân tán log
  app.use(requestIdMiddleware);

  // Middleware bảo mật HTTP headers
  app.use(helmet());

  // Cấu hình CORS cho frontend
  app.use(buildCorsMiddleware());

  // Kiểm tra Origin/Referer cho các request thay đổi dữ liệu (CSRF protection)
  app.use(verifyCsrfOrigin);

  // Ghi log request
  if (config.nodeEnv !== 'test') {
    app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));
  }

  // Giới hạn tần suất riêng cho đăng nhập / đăng ký (chống dò mật khẩu brute-force)
  app.use(['/api/users/login', '/users/login', '/api/users/register', '/users/register'], authRateLimiter);

  // Giới hạn tần suất request chung (Rate Limiting)
  app.use(rateLimiter);
  app.use(limitQueryString);

  // 1. Các endpoint quản trị & health check của API Gateway
  app.use('/', gatewayRoutes);

  // 2. Chặn khởi tạo thanh toán trực tiếp từ bên ngoài (chỉ cho phép order-service gọi nội bộ)
  app.use(blockPublicPaymentCreate);

  // 3. Đăng ký Reverse Proxy cho từng microservice
  // Lưu ý: Không dùng express.json() trước các proxy này để giữ nguyên stream dữ liệu (JSON, multipart, headers)
  for (const service of Object.values(config.services)) {
    app.use(createServiceProxy(service));
  }

  // 4. Xử lý khi không tìm thấy route (404)
  app.use(notFoundHandler);

  // 5. Xử lý lỗi toàn cục (500)
  app.use(errorHandler);

  return app;
}

export default createApp;
