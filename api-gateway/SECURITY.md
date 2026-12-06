# Nâng cấp Bảo mật — `api-gateway`

Các biện pháp bảo mật đã triển khai trong `api-gateway/`:

1. **Chống CSRF qua kiểm tra `Origin` / `Referer` (`src/middleware/security.js`, `src/app.js`)**
   - Middleware `verifyCsrfOrigin` kiểm tra header `Origin` / `Referer` đối với mọi request thay đổi dữ liệu (`POST`, `PUT`, `PATCH`, `DELETE`). Nếu xuất phát từ nguồn không nằm trong danh sách `CORS_ORIGIN` cho phép (hoặc khác Host), hệ thống trả về `403 CSRF_ORIGIN_DENIED`.

2. **CORS chặt chẽ (`src/middleware/cors.js`, `src/config/env.js`)**
   - Mặc định chỉ định rõ danh sách origin của Frontend (`http://localhost:5173,http://localhost:8081,http://localhost:3000`), tuyệt đối không dùng `*` kèm `credentials: true`.

3. **Rate Limiting cho endpoint nhạy cảm & toàn hệ thống (`src/middleware/rate-limiter.js`)**
   - Giới hạn riêng `AUTH_RATE_LIMIT_MAX=20` req / 15 phút / IP cho `/api/users/login` và `/api/users/register` để chống brute-force mật khẩu.
   - Giới hạn chung `RATE_LIMIT_MAX=500` req / 15 phút / IP, kết hợp `TRUST_PROXY`.

4. **Chặn gọi `POST /api/payments` và `/internal/*` từ bên ngoài (`src/middleware/security.js`)**
   - Chặn `POST /api/payments` công khai (`403 PAYMENT_CREATION_FORBIDDEN`) và không proxy bất kỳ đường dẫn `/internal/*` nào ra ngoài.

5. **Security Headers & Truy vết**: Sử dụng `helmet`, ẩn `X-Powered-By`, gắn `X-Request-Id`.
