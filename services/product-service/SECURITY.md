# Nâng cấp Bảo mật — `services/product-service`

1. **Ghim thuật toán JWT `HS256`** (`src/middlewares/auth.js`): Truyền `{ algorithms: ['HS256'] }` vào `jwt.verify` để chặn token không ký (`alg: none`).
2. **Lọc URL ảnh hợp lệ** (`src/validators/product.schema.js`): Chỉ chấp nhận `imageUrl` bắt đầu bằng `http://` hoặc `https://` để tránh lỗi XSS dạng `javascript:`.
3. **CORS chặt chẽ & Ẩn header máy chủ** (`src/app.js`): Sử dụng whitelist `CORS_ORIGIN` và `app.disable('x-powered-by')`.
