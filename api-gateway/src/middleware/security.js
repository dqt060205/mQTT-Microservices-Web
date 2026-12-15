import { getAllowedOrigins } from './cors.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function extractOrigin(req) {
  const originHeader = req.get('origin');
  if (originHeader) {
    try {
      return new URL(originHeader).origin;
    } catch {
      return null;
    }
  }

  const refererHeader = req.get('referer');
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin;
    } catch {
      return null;
    }
  }

  return undefined; // Không có Origin/Referer (API client như curl/Postman)
}

/**
 * Chống CSRF cơ bản phía server: kiểm tra Origin/Referer cho các request thay đổi dữ liệu
 * (POST, PUT, PATCH, DELETE) phải khớp với whitelist CORS_ORIGIN hoặc cùng Host với Gateway.
 */
export function verifyCsrfOrigin(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const requestOrigin = extractOrigin(req);
  if (requestOrigin === undefined) {
    return next();
  }

  const host = req.get('host');
  const sameOrigin = host ? `${req.protocol}://${host}` : null;
  const allowedOrigins = getAllowedOrigins();

  if (
    requestOrigin &&
    ((sameOrigin && requestOrigin === sameOrigin) || allowedOrigins.includes(requestOrigin))
  ) {
    return next();
  }

  const message = 'Request bị từ chối do Origin/Referer không hợp lệ (CSRF protection).';
  return res.status(403).json({
    success: false,
    message,
    error: {
      code: 'CSRF_ORIGIN_DENIED',
      message,
    },
  });
}

/**
 * Chặn client bên ngoài gọi trực tiếp POST /api/payments qua Gateway.
 * Thanh toán chỉ được phép khởi tạo nội bộ từ order-service trong mạng Docker backend.
 */
export function blockPublicPaymentCreate(req, res, next) {
  if (req.method === 'POST' && (req.path === '/api/payments' || req.path === '/payments')) {
    const message = 'Không thể khởi tạo thanh toán trực tiếp qua cổng công khai. Vui lòng đặt hàng qua /api/orders.';
    return res.status(403).json({
      success: false,
      message,
      error: {
        code: 'PAYMENT_CREATION_FORBIDDEN',
        message,
      },
    });
  }
  next();
}
export function limitQueryString(req, res, next) {
  const start = req.originalUrl.indexOf('?');
  if (start === -1) return next();

  const query = req.originalUrl.slice(start + 1);
  if (Buffer.byteLength(query) <= 2048 && query.split('&', 33).length <= 32) return next();

  return res.status(400).json({
    success: false,
    error: { code: 'QUERY_LIMIT_EXCEEDED', message: 'Tham số truy vấn vượt quá giới hạn.' },
  });
}
