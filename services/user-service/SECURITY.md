# Nâng cấp Bảo mật — `services/user-service`

Các biện pháp bảo mật đã triển khai trong `services/user-service/`:

1. **Access Token ngắn hạn & Payload an toàn (`src/utils/jwt.js`, `src/controllers/user.controller.js`)**:
   - Đổi thời hạn JWT mặc định từ `7d` xuống `1h` (`JWT_EXPIRES_IN=1h`), ghim thuật toán `HS256`.
   - Payload JWT chỉ chứa `{ sub, role }`, không chứa thông tin nhạy cảm (`email`, `phone`, `passwordHash`).
2. **Không trả về `passwordHash` (`src/services/user.service.js`)**: Sử dụng `SAFE_USER_SELECT` cho các hàm đọc/cập nhật hồ sơ (`GET/PATCH /api/users/me`).
3. **Băm mật khẩu bằng `bcryptjs` cost factor = 10 (`src/utils/password.js`)**.
4. **Kiểm tra `isActive` (`src/controllers/user.controller.js`)**: Chặn tài khoản bị khóa đăng nhập hoặc truy cập `/api/users/me` (`403 ACCOUNT_DISABLED`).
5. **Validate đầu vào & URL an toàn**: Kiểm tra email hợp lệ, mật khẩu tối thiểu 8 ký tự, `avatarUrl` chỉ dùng `http://` hoặc `https://`.
6. **CORS chặt chẽ (`src/app.js`)**: Chỉ cho phép các origin trong `CORS_ORIGIN`, không dùng `*` kèm `credentials: true`.
7. **Kiểm tra `JWT_SECRET` khi khởi động (`src/server.js`)**.
