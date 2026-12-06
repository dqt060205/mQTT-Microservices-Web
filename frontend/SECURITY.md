# Nâng cấp Bảo mật — `frontend`

Các biện pháp bảo mật đã triển khai trong `frontend/`:

1. **Chống XSS bằng `DOMPurify` & kiểm tra URL an toàn (`src/utils/sanitize.js`, `src/api/real.js`)**
   - Sử dụng `DOMPurify` (`sanitizeText`) để làm sạch các chuỗi nhập liệu (tên người dùng, thông tin sản phẩm, địa chỉ giao hàng) trước khi gửi API.
   - Sử dụng `safeHttpUrl` kiểm tra mọi URL ảnh/video (`imageUrl`, `videoUrl`) chỉ cho phép giao thức `http://` hoặc `https://` trước khi gắn vào `<img>` hoặc `<a>`.
   - Giao diện React tự động thực hiện Output Escaping trong JSX và tuyệt đối không dùng `innerHTML` / `dangerouslySetInnerHTML`.

2. **Content-Security-Policy & Security Headers (`frontend/nginx.conf`)**
   - `Content-Security-Policy`: Giới hạn `script-src 'self'`, chỉ cho phép nhúng iframe từ `https://www.youtube-nocookie.com` cho video hướng dẫn, chặn `frame-ancestors 'none'`.
   - `X-Frame-Options: DENY`: Chống Clickjacking.
   - `X-Content-Type-Options: nosniff`: Chống MIME-sniffing.
   - `Referrer-Policy: strict-origin-when-cross-origin` & `server_tokens off;`.
