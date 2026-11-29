# Kế hoạch Bảo mật Cơ bản — mQTT Microservices

Tài liệu mô tả các biện pháp bảo mật **kinh điển, thiết yếu và dễ bảo trì** phù hợp với quy mô đồ án môn học Microservices. Chi tiết nâng cấp được ghi tại file `SECURITY.md` trong từng thư mục đã sửa.

---

## 1. Các lỗ hổng kinh điển đã khắc phục

| Hạng mục | Rủi ro trước đây | Cách khắc phục đơn giản đã làm | Thư mục |
|---|---|---|---|
| **Rò rỉ mật khẩu băm (`passwordHash`)** | `GET/PATCH /api/users/me` trả về cả `passwordHash` từ Prisma | Dùng `SAFE_USER_SELECT` loại bỏ `passwordHash` khỏi mọi response | `services/user-service` |
| **Tài khoản bị khóa vẫn đăng nhập được** | Chưa kiểm tra cột `isActive` của User | Kiểm tra `user.isActive` ở `login`, `getMe`, `updateMe` (trả `403`) | `services/user-service` |
| **JWT `alg: none` / đổi thuật toán** | Một số service gọi `jwt.verify` chưa ghim `HS256` | Thêm `{ algorithms: ['HS256'] }` vào `jwt.verify` ở toàn bộ 6 services | Tất cả 6 `services/*` |
| **Brute-force mật khẩu** | `/login`, `/register` dùng chung ngưỡng 500 req/15p | Thêm `authRateLimiter` riêng (20 req/15p/IP) tại Gateway | `api-gateway` |
| **Gọi thẳng tạo thanh toán** | Client có thể gọi thẳng `POST /api/payments` qua Gateway | Chặn `POST /api/payments` tại Gateway (`403`), chỉ cho `order-service` gọi trong mạng nội bộ | `api-gateway` |
| **Stored XSS qua URL ảnh** | `imageUrl` có thể nhập `javascript:...` | Ràng buộc `imageUrl` phải bắt đầu bằng `http://` hoặc `https://` | `services/product-service` |
| **Thiếu Security Headers cho Web** | Nginx chưa ẩn phiên bản và thiếu header chống clickjacking | Thêm `server_tokens off`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` | `frontend` |

---

## 2. Những biện pháp có sẵn trong hệ thống

- Cô lập mạng Docker 2 lớp: `edge` (`frontend` ↔ `api-gateway`) và `backend` (`api-gateway` ↔ 6 services ↔ PostgreSQL).
- Database per service: 6 database và 6 role Postgres riêng biệt.
- Truy vấn qua Prisma ORM (chống SQL Injection), validate đầu vào bằng Zod.
- Mật khẩu băm bằng `bcryptjs`, container chạy bằng user `node` (không chạy `root`).
- `helmet` bật sẵn trên Gateway và tất cả services.

---

## 3. Hướng phát triển mở rộng (tùy chọn khi đưa lên Production thật)

- Bật HTTPS tự động (Caddy / Cloudflare) và thêm header HSTS/CSP đầy đủ.
- Chuyển JWT sang khóa bất đối xứng RS256 và dùng Refresh Token.
- Thêm khóa xác thực nội bộ giữa các service (`order-service` ↔ `payment-service`) nếu mở rộng sang nhiều máy chủ.
