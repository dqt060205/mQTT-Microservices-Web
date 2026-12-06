# Nâng cấp Bảo mật — `services/order-service`

1. **Ghim thuật toán JWT `HS256`** (`src/middlewares/auth.js`): Truyền `{ algorithms: ['HS256'] }` vào `jwt.verify` để từ chối token giả mạo không ký (`alg: none`).
2. **Chống IDOR & Phân quyền RBAC**: `getOrder` / `cancelOrder` kiểm tra quyền sở hữu `userId === req.user.id` (trừ `ADMIN`), trả `404` để không lộ ID đơn của người khác; `/all` và `/status` bảo vệ bằng `requireAdmin`.
3. **CORS chặt chẽ & Ẩn header máy chủ** (`src/app.js`): Sử dụng whitelist `CORS_ORIGIN` và `app.disable('x-powered-by')`.
