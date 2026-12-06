# Kế hoạch & Checklist Bảo mật — mQTT Microservices

Tài liệu đối chiếu trực tiếp toàn bộ mã nguồn (backend & frontend) theo **Security Requirements Checklist** của dự án.

---

## 1. Phòng chống lỗ hổng phổ biến

| Yêu cầu | Biện pháp đã triển khai | Vị trí mã nguồn |
|---|---|---|
| **Chống XSS (Output Escaping & No `innerHTML`)** | React tự động escape dữ liệu render trong JSX; tuyệt đối không dùng `innerHTML` hay `dangerouslySetInnerHTML`. | `frontend/src/**` |
| **Sanitize đầu vào bằng `DOMPurify`** | Dùng `DOMPurify` (`sanitizeText`) làm sạch dữ liệu form (đăng ký, sản phẩm, đơn hàng) và `safeHttpUrl` chỉ cho phép `http(s)://` trên `<img>` / `<a>`. | `frontend/src/utils/sanitize.js`, `frontend/src/api/real.js`, `ProductImage.jsx`, `Tutorials.jsx`, `TutorialDetail.jsx`, `ProductDetail.jsx` |
| **HTTP Header `Content-Security-Policy`** | Bật `Content-Security-Policy: default-src 'self'; script-src 'self'; ... frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'` trên Nginx; kết hợp `helmet()` ở Gateway & Backend. | `frontend/nginx.conf`, `api-gateway/src/app.js` |
| **Chống CSRF (`Origin`/`Referer` check)** | Hệ thống dùng header `Authorization: Bearer <jwt>` (không tự động gửi cookie). Tại Gateway, middleware `verifyCsrfOrigin` kiểm tra `Origin`/`Referer` cho mọi request `POST`, `PUT`, `PATCH`, `DELETE` phải khớp `CORS_ORIGIN` hoặc cùng Host (`403 CSRF_ORIGIN_DENIED`). | `api-gateway/src/middleware/security.js`, `api-gateway/src/app.js` |
| **Chống SQL Injection** | Toàn bộ truy vấn dùng Prisma ORM (Parameterized Queries / Prepared Statements), không nối chuỗi SQL; kiểm tra đầu vào bằng Zod (`product`, `cart`, `order`, `tutorial`) và validator riêng (`user`, `payment`). *(Dự án dùng PostgreSQL, không dùng NoSQL/MongoDB).* | `services/*/prisma/`, `services/*/src/validators/` |
| **Chống IDOR (Ownership Check)** | • `cart-service`: mọi sửa/xóa item đều lọc theo `cart: { userId }`.<br>• `order-service`: `getOrder`/`cancelOrder` lọc theo `{ id, userId }` (trừ `ADMIN`).<br>• `payment-service`: `assertOwnerOrAdmin` kiểm tra `payment.userId === user.id`.<br>• `user-service`: chỉ dùng `/api/users/me` lấy từ `req.user.sub`. | `services/cart-service/src/services/cart.service.js`, `services/order-service/src/services/order.service.js`, `services/payment-service/src/services/payment.service.js` |

---

## 2. Xác thực & Phân quyền cơ bản

| Yêu cầu | Biện pháp đã triển khai | Vị trí mã nguồn |
|---|---|---|
| **Băm mật khẩu (`bcrypt`, cost = 10)** | Dùng `bcryptjs` với cost factor = 10; tuyệt đối không lưu hoặc trả về `passwordHash` (`SAFE_USER_SELECT`). | `services/user-service/src/utils/password.js`, `user.service.js` |
| **Bảo mật Cookie** | Hiện tại xác thực dùng Stateless Bearer Token qua header `Authorization` (không lưu token nhạy cảm vào cookie). Nếu bổ sung cookie trong tương lai phải bật `HttpOnly; SameSite=Lax; Secure`. | — |
| **Phân quyền (RBAC)** | Middleware `requireAdmin` kiểm tra vai trò `admin` phía server trên mọi route quản trị (`products`, `categories`, `tutorials`, `orders/all`, `orders/:id/status`, `payments/:id/refund`). | `services/*/src/middlewares/auth.js` |
| **JWT an toàn & ngắn hạn** | • Payload chỉ chứa `{ sub, role }`, không chứa dữ liệu nhạy cảm.<br>• Access Token ngắn hạn: mặc định `1h` (`JWT_EXPIRES_IN=1h`), gửi qua `Authorization: Bearer <token>`.<br>• Ghim chặt `{ algorithms: ['HS256'] }` ở mọi service (chặn `alg: none`). | `services/user-service/src/utils/jwt.js`, `services/*/src/middlewares/auth.js` |

---

## 3. Bảo mật API & Header cơ bản

| Yêu cầu | Biện pháp đã triển khai | Vị trí mã nguồn |
|---|---|---|
| **CORS chặt chẽ** | Cấu hình rõ danh sách origin được phép (`http://localhost:5173,http://localhost:8081,http://localhost:3000`); không bao giờ mở `*` kèm `credentials: true`. | `api-gateway/src/middleware/cors.js`, `services/*/src/app.js` |
| **Chống Clickjacking** | `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'` ở Nginx; `helmet()` ở Gateway & Backend. | `frontend/nginx.conf`, `api-gateway/src/app.js` |
| **Rate Limiting** | `authRateLimiter` (20 req/15 phút/IP) riêng cho `/login`, `/register` chống brute-force; `rateLimiter` chung (500 req/15 phút/IP) với `TRUST_PROXY`. | `api-gateway/src/middleware/rate-limiter.js` |
| **Bảo vệ API nội bộ** | Gateway chặn `POST /api/payments` từ bên ngoài (`403`) và không route `/internal/*`; các endpoint `/internal/*` của `product-service` và `payment-service` được bảo vệ bằng `X-Internal-Key` (`timingSafeEqual`). | `api-gateway/src/middleware/security.js`, `services/product-service/src/middlewares/internal.js`, `services/payment-service/src/middleware/internal.js` |
