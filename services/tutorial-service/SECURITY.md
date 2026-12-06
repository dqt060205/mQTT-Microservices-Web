# Nâng cấp Bảo mật — `services/tutorial-service`

1. **Ghim thuật toán JWT `HS256`** (`src/middlewares/auth.js`): Truyền `{ algorithms: ['HS256'] }` vào `jwt.verify` để từ chối token giả mạo không ký (`alg: none`).
2. **Lọc URL ảnh/video hợp lệ** (`src/validators/tutorial.schema.js`): Ràng buộc `imageUrl` và `videoUrl` chỉ chấp nhận `http://` hoặc `https://` để chặn XSS dạng `javascript:`.
3. **CORS chặt chẽ & Ẩn header máy chủ** (`src/app.js`): Sử dụng whitelist `CORS_ORIGIN` và `app.disable('x-powered-by')`.
