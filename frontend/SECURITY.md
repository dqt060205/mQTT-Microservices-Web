# Nâng cấp Bảo mật — `frontend`

Các biện pháp bảo mật kinh điển đã bổ sung trong `frontend/nginx.conf`:

- `server_tokens off;`: Ẩn thông tin phiên bản Nginx trên HTTP header.
- `X-Content-Type-Options: nosniff`: Chống trình duyệt tự suy đoán kiểu MIME.
- `X-Frame-Options: DENY`: Chống tấn công Clickjacking (cấm nhúng web vào `<iframe>`).
- `Referrer-Policy: strict-origin-when-cross-origin`: Hạn chế lộ thông tin URL qua header `Referer`.
