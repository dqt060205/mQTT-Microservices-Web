# Audit và bảo mật mQTT

Đọc cùng [kiến trúc hiện tại](architechture.md), [hợp đồng API](api-design.md) và [bằng chứng kiểm chứng](progress.md). Mức độ dưới đây mô tả tác động trong đồ án khi rà mã. Mức độ advisory của thư viện có thể khác, tùy chế độ sử dụng.

## Phát hiện trước triển khai và cách đã xử lý

| Mức ban đầu | Rủi ro đã thấy | Trạng thái và nguồn kiểm tra |
|---|---|---|
| High | Khởi tạo thanh toán tin vào quy tắc chặn của Gateway | Đã chuyển việc tạo thanh toán sang Payment nội bộ có kiểm tra caller. Order đưa số tiền từ đơn đã lưu. Gateway chặn route tạo công khai và loại header nội bộ khỏi proxy. [Payment app](../services/payment-service/src/app.js) · [Gateway proxy](../api-gateway/src/services/proxy.js) |
| High | Reserve/release thiếu mã đơn, lỗi mạng có thể giữ mất hàng hoặc hoàn lặp | Ledger và reservation theo order ID, ghi cùng cập nhật kho. Order lưu bước chờ để retry. [Inventory](../services/product-service/src/services/inventory.service.js) · [Order](../services/order-service/src/services/order.service.js) |
| High | Kết quả Payment và Order có thể lệch khi timeout, hoàn tiền hoặc hủy lặp | Phân biệt thất bại đã biết với chưa rõ kết quả. Refund Admin đi qua Order. Payment dùng idempotency và advisory lock. Các đơn legacy còn cần đối soát nơi thiếu dữ liệu. [Payment service](../services/payment-service/src/services/payment.service.js) · [Order service](../services/order-service/src/services/order.service.js) |
| High | Form sửa sản phẩm ghi đè tồn, xóa cứng mất dữ liệu đối chiếu | Kho có API điều chỉnh và lịch sử riêng. Ẩn sản phẩm và giữ snapshot. [Product controller](../services/product-service/src/controllers/product.controller.js) |
| Medium | Giỏ chỉ kiểm tra lượng thêm, checkout dọn cả giỏ | Kiểm tra số lượng sau ghi trong transaction Cart. Checkout xóa dòng theo snapshot. [Cart](../services/cart-service/src/services/cart.service.js) |
| Medium | Kiểm tra và xóa danh mục có thể xen với gán sản phẩm | FK Product → Category dùng `RESTRICT`, thao tác xung đột trả `409`. [Category](../services/product-service/src/services/category.service.js) |
| Medium | Kiểu input, thông điệp lỗi và đường truy cập proxy chưa nhất quán | Đã bổ sung giới hạn/validation ở các luồng sửa, bỏ stack khỏi phản hồi Payment, giảm thông tin topology trong một số phản hồi Gateway và giới hạn cổng Gateway dev ở loopback. Còn kiểm tra topology khi biết môi trường triển khai thật. [User controller](../services/user-service/src/controllers/user.controller.js) · [Payment errors](../services/payment-service/src/middleware/error-handler.js) · [Compose override](../compose.override.yaml) |

## Kiểm soát hiện tại

- User Service băm mật khẩu bằng bcryptjs; DTO hồ sơ dùng trường được chọn và không xuất giá trị băm. JWT Bearer HS256 có hạn và frontend giữ trong `localStorage`. Quyền định danh theo JWT và kiểm tra sở hữu ở backend. Hộp điều hướng Admin chỉ là điều khiển giao diện.
- Địa chỉ nhận hàng chỉ được sửa và đọc qua hồ sơ của chính chủ. Order lấy bản chụp theo JWT, giới hạn truy cập đơn theo chủ đơn và Admin. Chỉ Admin được duyệt đơn và xác nhận thu tiền COD mô phỏng. Dùng thông tin nhận hàng mẫu khi trình bày đồ án.
- Bản online nhận API công khai qua Gateway và dùng khóa `RENDER_SERVICE_KEY` để bảo vệ cổng HTTPS của sáu service nghiệp vụ. Gateway gỡ header xác thực service do client gửi và dùng giá trị cấu hình. Xác thực JWT, quyền sở hữu, quyền Admin và khóa `INTERNAL_API_KEY` áp dụng tiếp trong từng service. [Cấu hình online](deploy-online.md)
- Gateway giới hạn request chung và riêng với đăng nhập/đăng ký, cấu hình CORS và kiểm tra Origin/Referer cho request thay đổi dữ liệu khi có các header đó. Nginx gửi CSP, giới hạn nguồn script và trình phát iframe. Kiểm tra phân quyền ở mỗi service vẫn bắt buộc.
- Nội dung review/tutorial được render bằng JSX dạng text. URL và YouTube ID có kiểm tra riêng. Prisma dựng cấu trúc truy vấn phía server; SQL báo cáo và khóa Payment dùng tham số. Review công khai chỉ chọn thông tin hiển thị, điểm, nội dung và mốc thời gian.
- Product chỉ cho Admin ghi ảnh. Ảnh tải lên được giới hạn kích thước, kiểm tra và mã hóa lại thành JPEG tại backend. Endpoint đọc phục vụ kiểu `image/jpeg` trên đường dẫn do ứng dụng sinh. Backend không tải ảnh từ URL do người dùng nhập. [Hợp đồng API](api-design.md)
- Gateway không định tuyến `/internal`. Các nhóm thao tác nội bộ của Product, Order, Payment và Cart đều kiểm tra khóa. Tài liệu chỉ ghi tên biến môi trường hoặc tên header phục vụ cấu hình, không ghi giá trị.
- Payment xác minh HMAC-SHA512, merchant, mã giao dịch và số tiền đối với kết quả VNPAY Sandbox. IPN ghi trạng thái có điều kiện trên bản ghi đang chờ. Return URL đưa người dùng về frontend để đọc kết quả đã lưu. Gateway ghi log callback theo đường dẫn để tránh lưu query thanh toán. [Luồng VNPAY Sandbox](vnpay-sandbox.md)
- [Script dry-run](../tools/audit-stored-content.mjs) quét Product, User và Tutorial theo URL DB được cung cấp. Báo cáo chỉ xuất ID, trường và loại dấu hiệu. Cần rà thủ công để phân biệt văn bản hợp lệ và nội dung cần kiểm duyệt. Dùng quyền đọc và DB được phép khi chạy.

## Vấn đề còn mở

| Ưu tiên | Vấn đề | Hành động khi tiếp tục |
|---|---|---|
| Cao trước triển khai | Dữ liệu legacy không có đầy đủ bản ghi giữ hàng hoặc ngày hoàn thành | Sao lưu và đối soát trên bản sao. Không tự giữ hàng lại hoặc gán mốc hoàn thành bằng `updatedAt` hàng loạt. |
| Trung bình | JWT đã cấp giữ role tới lúc hết hạn ở phần lớn service. Tắt tài khoản được kiểm tra tại User Service; không có kho phiên/thu hồi tập trung | Giữ hợp đồng hiện tại cho đến khi có quyết định thay đổi. Xác định nhu cầu thu hồi trước khi chọn cơ chế session mới. |
| Trung bình | Native proxy/IP và rate limit phụ thuộc topology. Store rate-limit theo tiến trình | Kiểm tra `TRUST_PROXY`, origin, cổng publish và chuyển tiếp IP ở môi trường dự kiến. |
| Trung bình | Advisory gián tiếp còn ghi nhận trong toolchain Prisma (`deepmerge-ts`, `effect`) và dependency dev (`minimatch`) | Dò lại lockfile trên nhánh hiện tại và phân tích đường chạy trước khi chọn nâng cấp. Không mặc định override major. [deepmerge-ts](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) · [Effect](https://github.com/advisories/GHSA-7589-6fvf-x4pw) · [minimatch](https://github.com/advisories/GHSA-c859-jr93-m5j4) |
| Trung bình | Sự cố kéo dài cần đối soát operation chờ; chưa có bằng chứng thử lỗi ở mọi thời điểm giữa các commit | Kiểm tra fault injection nghiệp vụ trên DB biệt lập và bổ sung ca phục hồi theo rủi ro. |
| Thấp | Quét dữ liệu thật, cấu hình TLS và sức chịu tải thực tế chưa xác nhận | Thực hiện trên môi trường được phép, ghi rõ phạm vi và kết quả. |

Audit ban đầu đối chiếu 295 tên package công khai trong 7 lockfile và ghi nhận 10 advisory khớp phiên bản qua npm. Advisory riêng của Vite xếp Critical khi dev server của phiên bản bị ảnh hưởng được chủ động mở ra mạng. Proxy middleware có advisory High với điều kiện bật WebSocket; cấu hình Gateway đã rà chỉ dùng proxy HTTP. React Router và Zod cũng được cập nhật theo phát hiện. Phiên bản nâng cấp nằm trong [tiến độ](progress.md). Đối chiếu lại lockfile vì danh sách advisory có thể đổi theo thời gian. [Vite](https://github.com/vitejs/vite/security/advisories/GHSA-p4f5-76q4-ffq7) · [HTTP proxy middleware](https://github.com/advisories/GHSA-hvp5-3mrg-q5hg) · [React Router](https://github.com/advisories/GHSA-x8j4-g9rr-8j87) · [Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)
