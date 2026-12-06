# Nâng cấp Bảo mật — `services/cart-service`

1. **Ghim thuật toán JWT `HS256`** (`src/middlewares/auth.js`): Truyền `{ algorithms: ['HS256'] }` vào `jwt.verify` để từ chối token giả mạo không ký (`alg: none`).
2. **Chống IDOR**: Mọi thao tác cập nhật/xóa mặt hàng đều lọc theo `cart: { userId }` (`src/services/cart.service.js`).
3. **CORS chặt chẽ & Ẩn header máy chủ** (`src/app.js`): Sử dụng whitelist `CORS_ORIGIN` và `app.disable('x-powered-by')`.
