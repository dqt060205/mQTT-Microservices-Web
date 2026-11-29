# Nâng cấp Bảo mật — `services/user-service`

Các biện pháp bảo mật kinh điển đã khắc phục trong `services/user-service/`:

1. **Không trả về `passwordHash`** (`src/services/user.service.js`): Sử dụng `SAFE_USER_SELECT` cho các hàm đọc/cập nhật hồ sơ (`GET/PATCH /api/users/me`).
2. **Kiểm tra `isActive`** (`src/controllers/user.controller.js`): Chặn tài khoản bị khóa đăng nhập hoặc sử dụng `/api/users/me` (`403 ACCOUNT_DISABLED`).
3. **Validate đầu vào cơ bản**: Chuẩn hóa email chữ thường, kiểm tra định dạng email và yêu cầu mật khẩu tối thiểu 6 ký tự khi đăng ký.
4. **Kiểm tra `JWT_SECRET` khi khởi động** (`src/server.js`): Từ chối chạy nếu thiếu biến môi trường `JWT_SECRET`.
