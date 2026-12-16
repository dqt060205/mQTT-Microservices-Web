# Kiến trúc và luồng nghiệp vụ mQTT

Phạm vi hiện tại là cửa hàng linh kiện và hướng dẫn thực hành cho đồ án. [API](api-design.md) mô tả hợp đồng request/response. [Tiến độ](progress.md) ghi bằng chứng chạy và việc còn mở. Khi triển khai, đối chiếu đường dẫn nguồn trong từng mục với nhánh đang làm.

## Cấu trúc và quyền sở hữu dữ liệu

React 18, Vite 6 và React Router 7 chạy SPA. Auth và Cart dùng React Context. Giao tiếp API qua `frontend/src/api/real.js`. Vite proxy trong môi trường phát triển. Nginx phục vụ SPA và chuyển `/api` sang Gateway trong Docker. Chế độ mock là tùy chọn phát triển đã có. Mặc định mẫu cấu hình dùng backend thật.

```mermaid
flowchart LR
    FE["React · Nginx hoặc Vite"] --> GW["API Gateway"]
    GW --> U["User"]
    GW --> P["Product"]
    GW --> C["Cart"]
    GW --> O["Order"]
    GW --> PA["Payment demo"]
    GW --> T["Tutorial"]
    C -->|Đọc sản phẩm| P
    O -->|Đọc giỏ và dọn snapshot| C
    O -->|Đọc giá và cập nhật giữ hàng| P
    O -->|Ghi thanh toán và hoàn tiền demo| PA
    P -->|Xác minh mua hàng| O
    P -->|Tên hiển thị qua hồ sơ| U
    PA -.->|Hoàn tiền do Admin yêu cầu đi qua hủy đơn| O
```

| Thành phần | Công nghệ và cổng container | Dữ liệu sở hữu |
|---|---|---|
| Gateway | Node 22, Express 5, HTTP proxy, 8080 | Định tuyến theo nhóm tài nguyên, CORS, giới hạn tần suất, request ID và health. |
| User | Node 22, Express 5, Prisma, 3001 | `user_db` lưu `User`, hồ sơ, trạng thái tài khoản, role và mật khẩu đã băm. |
| Product | Node 22, Express 4, Prisma, Zod, 3002 | `product_db` lưu `Category`, `Product`, `InventoryReservation`, `InventoryTransaction`, `Review`, `ReviewModerationLog`. |
| Cart | Node 22, Express 4, Prisma, Zod, 3003 | `cart_db` lưu `Cart` theo user và `CartItem` duy nhất theo cặp giỏ và sản phẩm. |
| Order | Node 22, Express 4, Prisma, Zod, 3004 | `order_db` lưu `Order`, `OrderItem`, `OrderStatusHistory`, bước xử lý còn chờ và mốc hoàn thành. |
| Payment | Node 22, Express 5, Prisma, 3005 | `payment_db` lưu `Payment` với trạng thái và kết quả mô phỏng. |
| Tutorial | Node 22, Express 4, Prisma, Zod, 3006 | `tutorial_db` lưu `Tutorial`, `materials`, ảnh, video và trạng thái xuất bản. |

Compose dùng một PostgreSQL 16 instance với sáu database và role theo service. FK nằm trong database của service sở hữu. ID tham chiếu service khác được giải quyết bằng REST. Mạng `edge` nối frontend và Gateway, mạng `backend` nối Gateway, service và PostgreSQL. Cấu hình dev mở web ở `8081`, Gateway ở `127.0.0.1:8080` và PostgreSQL ở `127.0.0.1:15432`. Các endpoint `/internal` dùng xác thực nội bộ, đặt ngoài nhóm route công khai. [Compose](../compose.yaml) · [Override](../compose.override.yaml) · [Khởi tạo DB](../infrastructure/docker/postgres/init-databases.sh)

Môi trường demo online dùng Firebase Hosting cho SPA, bảy Render Web Service Free cho backend và sáu database PostgreSQL với role riêng trên một nhánh Neon. Các lời gọi giữa service đi qua HTTPS và phải có khóa xác thực của lớp triển khai. Gateway là điểm vào cho frontend, còn mỗi service xác thực JWT và quyền đối với dữ liệu của mình. [Triển khai online](deploy-online.md)

## Luồng người dùng và quản trị

| Luồng | Hành vi và nơi đọc nguồn |
|---|---|
| Đăng ký và phiên | `Login` và Auth Context gọi User qua Gateway. JWT Bearer HS256 mang định danh và role, mặc định 1 giờ. Auth Context gọi `/me` lúc khôi phục phiên. Mỗi service kiểm tra JWT và quyền của tài nguyên mình sở hữu. [User JWT](../services/user-service/src/utils/jwt.js) · [Auth Context](../frontend/src/context/AuthContext.jsx) |
| Danh mục và giá | Product tìm theo các trường cho phép, trả phân trang; frontend hiển thị số lượng. Admin có thể ẩn sản phẩm, chỉnh ngưỡng kho và gán lại danh mục. FK `RESTRICT` bảo vệ danh mục còn sản phẩm. Form chỉnh sản phẩm và API điều chỉnh kho có mục đích riêng. [Product service](../services/product-service/src/services/product.service.js) · [Product schema](../services/product-service/prisma/schema.prisma) |
| Giỏ hàng | Cart kiểm tra tổng số lượng mỗi lần ghi. Giỏ chỉ lưu số lượng, checkout kiểm tra và quyết định giữ hàng tại Product. Dòng có sản phẩm ngừng kinh doanh vẫn có thể xóa khỏi giỏ. [Cart service](../services/cart-service/src/services/cart.service.js) |
| Kho | `Product.stock` là số khả dụng. Giữ hàng gộp dòng trùng, sắp ID trước khi ghi và dùng một transaction Product DB. Bản ghi theo `orderId` phân biệt `HELD`, `CONFIRMED`, `RELEASED`. Hoàn kho ghi trạng thái và ledger trong cùng transaction, kể cả tạo mốc ngăn reserve đến muộn nếu phù hợp. Admin điều chỉnh theo delta và có thể gửi `expectedStock`. [Inventory service](../services/product-service/src/services/inventory.service.js) |
| Review | Product xác minh đơn `DELIVERED` qua Order và lấy tên hiển thị từ User. Một bản ghi mỗi user/sản phẩm, có kiểm tra quyền sở hữu và giới hạn gửi lại. Chỉ `VISIBLE` tham gia phân bố sao và trung bình. Admin ẩn/hiện có lý do và log. [Review routes](../services/product-service/src/routes/review.routes.js) · [Review service](../services/product-service/src/services/review.service.js) |
| Dashboard | Order tính số đơn và doanh thu tại backend, Product tính số liệu kho. Doanh thu dùng snapshot tiền của đơn `DELIVERED`, phân tháng bằng `completedAt` theo `Asia/Ho_Chi_Minh`. Đơn cũ thiếu ngày hoàn thành được cộng vào tổng và đếm riêng. [Báo cáo](../services/order-service/src/services/revenue.service.js) |
| Tutorial | Tutorial lưu danh sách vật tư theo bài, số lượng, ghi chú và tham chiếu SKU/ID tùy có trong catalog. Importer gắn ID qua Product API, giữ video hiện có khi thiếu lựa chọn mới và giữ số tồn của SKU đã có. Trình phát chỉ tải iframe YouTube sau thao tác phát. Catalog có 17 chủ đề và video chọn sẵn. [Catalog](../catalog/tutorial-topics.json) · [Importer](../tools/import-catalog.mjs) · [Trình phát](../frontend/src/components/YouTubeEmbed.jsx) |

## Checkout, retry và điều phối liên service

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant O as Order
    participant C as Cart
    participant P as Product
    participant PA as Payment
    FE->>O: POST /api/orders qua Gateway với khóa checkout
    O->>C: Lấy giỏ theo user
    O->>P: Lấy sản phẩm và giá hiện hành
    O->>O: Lưu snapshot và operation RESERVE
    O->>P: Giữ hàng theo mã đơn
    O->>O: Ghi operation PAY
    O->>PA: Tạo giao dịch demo theo mã đơn
    alt Thành công
        O->>O: Ghi PAID và CLEAR_CART
        O->>C: Xóa đúng dòng còn khớp snapshot
    else Từ chối thanh toán rõ ràng
        O->>O: Ghi PAYMENT_FAILED và RELEASE_FAILED
        O->>P: Hoàn kho theo mã đơn
    else Mất phản hồi hoặc lỗi tạm thời
        O->>O: Giữ operation để đối soát và thử lại
    end
```

- Khóa checkout theo `userId` và `checkoutKey`. Frontend gửi UUID và tái sử dụng khi phiên checkout còn cùng snapshot. Backend kiểm tra khóa đã dùng trước khi đọc lại giỏ. API giữ khả năng nhận request thiếu khóa cho client cũ. Với khóa cũ và dữ liệu yêu cầu khác, trả `409`.
- Order khóa giao dịch tạo đơn theo `userId` trong PostgreSQL. Nếu cùng tài khoản gửi lại cùng bản chụp giỏ bằng khóa khác, Order dùng lại đơn đang hoạt động. Khóa được nhả trước khi gọi kho và Payment. Bản chụp gồm ID dòng giỏ, số lượng và thời điểm sửa.
- `PAID` là đã thanh toán mô phỏng và đang chờ duyệt. `APPROVED` xác nhận lượng đã giữ, sau đó có thể qua `PROCESSING` hoặc đi thẳng `SHIPPED`, rồi `DELIVERED`. Khi giao xong không trừ kho lần nữa. Trạng thái vận chuyển và thanh toán được trả riêng.
- Từ chối trước khi duyệt cần lý do. Hủy có điều kiện theo trạng thái và bước đang chạy. Order ghi `CANCEL` hoặc `REJECT` rồi hoàn tiền nếu có và hoàn kho theo mã đơn. Việc gọi lại dựa trên operation và trạng thái hiện tại. Payment dùng khóa theo mã đơn và advisory lock cho thao tác mô phỏng.
- Worker trong Order quét bước đang chờ khoảng mỗi 10 giây. Chuyển trạng thái và ghi lịch sử trong cùng transaction Order DB. Transaction Product, Order và Payment có ranh giới riêng.
- Với VNPAY Sandbox, Order giữ bước `PAY` trong lúc khách thanh toán ở trang VNPAY. Payment xác nhận trạng thái qua IPN hoặc QueryDR, sau đó Order tiếp tục điều phối giỏ và kho. `demo` là chế độ mặc định cho nhánh chạy thử. [Cấu hình Sandbox](vnpay-sandbox.md)
- Khi tạo đơn mới, Order lấy hồ sơ nhận hàng qua REST của User bằng JWT của khách và lưu bản chụp vào Order DB. COD giữ kho, dọn các dòng giỏ đã đặt và chờ Admin duyệt. Bước `APPROVE` được lưu trước khi xác nhận giữ kho để worker có thể thử lại. Order ghi nhận thu tiền COD khi Admin xác nhận đã giao hàng mô phỏng.
- Migration đánh dấu `legacyStock` cho đơn cũ để tránh giữ lại hàng đã trừ. Trường hợp tồn hoặc thời điểm hoàn thành cũ thiếu bằng chứng phải đối soát trước khi chỉnh số liệu.

Điểm vào nguồn là [Order service](../services/order-service/src/services/order.service.js), [worker](../services/order-service/src/server.js), [Payment service](../services/payment-service/src/services/payment.service.js), [Inventory service](../services/product-service/src/services/inventory.service.js) và [test tích hợp](../tools/test-store.mjs).

## Quyết định đã thống nhất

| Quyết định | Cơ sở và ràng buộc khi tiếp tục |
|---|---|
| Giữ Gateway, REST và database theo service | Tương thích kiến trúc nhóm. Tên project không thể hiện broker runtime. Bài tutorial MQTT chỉ là nội dung học tập. |
| Điều phối từ Order và giữ operation bền vững | Lời gọi có thể commit rồi mất phản hồi. Retry dùng khóa nghiệp vụ và cập nhật có điều kiện. Tránh mở transaction xuyên database. |
| Giữ demo từ frontend đến Payment | Không cần trường thẻ, tài khoản thanh toán hoặc gọi đơn vị vận chuyển. Quyền Admin và quy trình duyệt vẫn hoạt động. |
| Giữ snapshot giá và soft-delete sản phẩm | Bảo toàn lịch sử; schema/migration thêm từng bước, không reset dữ liệu đang dùng. |
| Tái sử dụng Admin sản phẩm và thêm layout riêng | Các màn User giữ phong cách hiện tại. API đọc và route đã có được giữ tương thích khi có thể. |
| Số liệu dựa trên dữ liệu backend thật | Mock dùng riêng khi bật chế độ phát triển. Lỗi backend hiển thị theo luồng lỗi thay vì thay bằng số liệu mẫu. |

Xem [phát hiện bảo mật](security-plan.md) và [điểm bàn giao](progress.md) để biết giới hạn đã xác nhận và tình trạng triển khai.
