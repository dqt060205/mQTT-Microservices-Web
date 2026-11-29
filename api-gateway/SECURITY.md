# Nâng cấp Bảo mật — `api-gateway`

Các biện pháp bảo mật cơ bản, kinh điển đã bổ sung trong `api-gateway/`:

1. **Chống dò mật khẩu (Brute-force Rate Limiting)** (`src/middleware/rate-limiter.js`, `src/app.js`)
   - Áp dụng giới hạn tần suất riêng (`AUTH_RATE_LIMIT_MAX=20` req / 15 phút / IP) cho `/api/users/login` và `/api/users/register`.
2. **Chặn gọi `POST /api/payments` từ bên ngoài** (`src/middleware/security.js`, `src/app.js`)
   - Từ chối các request `POST /api/payments` đi qua cổng công khai (`403 PAYMENT_CREATION_FORBIDDEN`), đảm bảo thanh toán chỉ được khởi tạo qua luồng đặt hàng nội bộ từ `order-service`.
3. **Các bảo vệ tiêu chuẩn sẵn có**: `helmet`, `cors`, `TRUST_PROXY`, `X-Request-Id` và `rateLimiter` chung (`500` req / 15 phút / IP).
