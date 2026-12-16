import { createProxyMiddleware } from 'http-proxy-middleware';
import { config } from '../config/env.js';

/**
 * Tạo middleware reverse proxy chuyển tiếp request đến microservice tương ứng.
 * - Hỗ trợ cả đường dẫn chuẩn `/api/<resource>` và đường dẫn rút gọn `/<resource>`
 * - Tự động gắn header `X-Forwarded-Host`, `X-Forwarded-Proto`
 * - Xử lý bắt lỗi khi microservice đích bị ngắt kết nối hoặc timeout (HTTP 503)
 */
export function createServiceProxy(serviceDef) {
  return createProxyMiddleware({
    target: serviceDef.url,
    changeOrigin: true,
    pathFilter: serviceDef.routes,
    pathRewrite: (path) => (path.startsWith('/api/') ? path : `/api${path}`),
    timeout: config.proxyTimeout,
    proxyTimeout: config.proxyTimeout,
    on: {
      proxyReq: (proxyReq, req) => {
        proxyReq.removeHeader('x-internal-key');
        proxyReq.removeHeader('x-service-key');
        proxyReq.removeHeader('x-checkout-client-ip');
        if (serviceDef.id === 'order-service' && req.method === 'POST' && req.ip) {
          proxyReq.setHeader('X-Checkout-Client-IP', req.ip);
        }
        if (process.env.RENDER_SERVICE_KEY) proxyReq.setHeader('X-Service-Key', process.env.RENDER_SERVICE_KEY);
      },
      error: (err, req, res) => {
        console.error(
          `[Gateway Proxy Error] [${serviceDef.id}] ${req.method} ${req.path}: ${err.code ?? err.name}`
        );

        if (!res.headersSent) {
          const errorMessage = `Dịch vụ '${serviceDef.name}' (${serviceDef.id}) tạm thời không thể truy cập hoặc đã quá thời gian chờ.`;
          res.status(503).json({
            success: false,
            message: errorMessage,
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: errorMessage,
              service: serviceDef.id,
              timestamp: new Date().toISOString(),
            },
          });
        }
      },
    },
  });
}
