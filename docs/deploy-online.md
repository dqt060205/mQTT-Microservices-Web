# Triển khai demo online

Frontend dùng Firebase Hosting trên dự án Spark `mqtt-linhkien-btl-demo`. Backend dùng bảy Render Web Service Free vùng Singapore, gồm Gateway và sáu service nghiệp vụ. Database nằm trên nhánh `br-raspy-dust-biu6rgne`, dự án Neon `blue-recipe-68592167`, tổ chức `org-cool-frost-78182959`. Mỗi service dùng database và role riêng. Đăng ký và đăng nhập giữ luồng mật khẩu và JWT sau khi người dùng bỏ yêu cầu OTP. Thanh toán, hoàn tiền và giao hàng là mô phỏng.

- [Website demo](https://mqtt-linhkien-btl-demo.web.app)
- [Gateway và trạng thái sáu service](https://mqtt-linhkien-btl-gateway-dr99.onrender.com/services/health)
- [Render Blueprint](https://dashboard.render.com/blueprint/exs-dcg8sauc6qcc73e3b7b0)

## Chuẩn bị database

1. Xác nhận đúng nhánh Neon trước khi cấp quyền hoặc chạy migration. Sáu database có tên `user_db`, `product_db`, `cart_db`, `order_db`, `payment_db` và `tutorial_db` với role sở hữu tương ứng hậu tố `_svc`. Tạo role bằng SQL để tránh cấp `neon_superuser`. Thu hồi `CONNECT` mặc định của `PUBLIC` trên sáu database và kiểm tra role chỉ kết nối được database ứng dụng của mình trong số sáu database.
2. Trước mỗi lần deploy có migration mới, đặt `DATABASE_URL` trực tiếp qua TLS cho từng service và chạy `npx prisma migrate deploy` trong đúng thư mục service. Render dùng URL pooled TLS của role tương ứng với `schema=public`, `connection_limit=2` và `connect_timeout=15`. Xóa biến tạm khỏi shell sau khi dùng. [Neon và Prisma](https://www.prisma.io/docs/orm/v6/overview/databases/neon)
3. Tạo quản trị viên riêng với mật khẩu ngẫu nhiên và chạy [trình nhập catalog](../tools/import-catalog.mjs) qua Gateway. Seed quản trị viên mặc định trong User Service chỉ dành cho localhost. Nhập catalog sau khi các API sẵn sàng.

## Triển khai backend

1. Render đọc [render.yaml](../render.yaml) trên nhánh `deploy/render-demo`. Blueprint dùng `runtime: docker` và `plan: free` cho từng Web Service, tắt tự deploy và dùng URL HTTPS của các service. Dùng `render blueprints validate ./render.yaml` để kiểm tra YAML và xem trước bản đồng bộ trước khi duyệt thủ công. [Tài liệu Blueprint](https://render.com/docs/blueprint-spec)
2. Điền sáu giá trị `DATABASE_URL` vào các biến riêng của Render. Nhóm môi trường tạo ba giá trị chung `JWT_SECRET`, `INTERNAL_API_KEY` và `RENDER_SERVICE_KEY`. Các giá trị này chỉ được lưu trong nơi quản lý bí mật hoặc môi trường chạy.
3. Gateway dùng context `api-gateway` và lệnh mặc định của Dockerfile. Sáu service nghiệp vụ dùng context gốc và `dockerCommand` riêng để khởi động [tiến trình nhận yêu cầu](../infrastructure/render/start-service.mjs) trên cổng Render. Ứng dụng thực chạy trên loopback. Mọi API nghiệp vụ được nhận qua `X-Service-Key` từ Gateway hoặc service gọi chéo. Endpoint `GET /health` phục vụ Render. Gateway thay header của client bằng khóa cấu hình và gỡ `X-Internal-Key`. Các endpoint `/internal` tiếp tục yêu cầu `X-Internal-Key` của lớp nghiệp vụ. Docker Compose local chạy migration theo lệnh mặc định của các Dockerfile nghiệp vụ. Render dùng quy trình migration thủ công ở trên.
4. Kiểm tra `/health`, `/services/health`, các endpoint catalog và phản hồi 403 khi gọi trực tiếp API nghiệp vụ. Kiểm tra CORS từ hai domain Hosting được khai báo. Gateway trên Render cho phép 250 yêu cầu mỗi 15 phút mỗi IP và 20 yêu cầu đăng ký hoặc đăng nhập mỗi 15 phút mỗi IP. Bộ đếm theo tiến trình. Gateway chặn query string vượt 2 KiB hoặc 32 tham số trước khi chuyển tiếp. API danh sách vẫn phân trang ở backend.

Render Free ngừng chạy sau 15 phút không có truy cập và chia 750 giờ mỗi tháng cho cả workspace. Các Web Service của cấu hình này dùng HTTPS công khai để liên lạc. Lần đầu mở demo có thể cần chờ các service khởi động, nhất là khi thao tác cần nhiều service. [Giới hạn Render Free](https://render.com/docs/free)

## Triển khai frontend

Chạy khối lệnh PowerShell này từ thư mục gốc repo.

```powershell
$env:VITE_API_URL = 'https://mqtt-linhkien-btl-gateway-dr99.onrender.com/api'
$env:VITE_USE_MOCK = 'false'
npm.cmd --prefix frontend run build
firebase.cmd deploy --only hosting --project mqtt-linhkien-btl-demo
```

Hosting phục vụ `frontend/dist` và định tuyến các URL như `/tutorials` vào `index.html`. Kiểm tra tên miền công khai, mở lại trực tiếp một trang con và kiểm tra frontend gọi được đúng Gateway. [Cấu hình Firebase Hosting](https://firebase.google.com/docs/hosting/full-config)
