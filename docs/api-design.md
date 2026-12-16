# Thiết kế API — mQTT

Tài liệu mô tả các API mà frontend gọi qua **API Gateway**. Nội dung được viết theo đúng code hiện tại của từng service (user, product, cart, order, payment, tutorial). Chỗ nào code chưa nhất quán hoặc chưa làm xong thì được ghi rõ ở mục [Triển khai và kiểm thử](#10-triển-khai-bản-cập-nhật-và-kiểm-thử).

## 1. Quy ước chung

### 1.1 Địa chỉ

| Môi trường | Base URL |
|---|---|
| Qua frontend (nginx) khi chạy `docker compose` local | `http://localhost:8081/api` |
| Gọi thẳng gateway (chỉ khi dùng `compose.override.yaml`) | `http://localhost:8080/api` |
| Production | `https://<tên-miền>/api` |

Frontend chỉ nói chuyện với gateway. Các service phía sau không được mở ra ngoài (chúng nằm trong mạng `backend` của Docker).

### 1.2 Gateway định tuyến theo tiền tố

| Tiền tố | Service | Cổng nội bộ |
|---|---|---|
| `/api/users` | user-service | 3001 |
| `/api/products`, `/api/categories` | product-service | 3002 |
| `/api/cart` | cart-service | 3003 |
| `/api/orders` | order-service | 3004 |
| `/api/payments` | payment-service | 3005 |
| `/api/tutorials` | tutorial-service | 3006 |

Gateway giữ nguyên đường dẫn và body, không sửa nội dung request/response. Gateway cũng nhận đường dẫn rút gọn (`/users`, `/products`, …) nhưng frontend và nginx chỉ dùng dạng `/api/...`.

### 1.3 Định dạng dữ liệu

- Request và response dùng JSON (UTF-8), header `Content-Type: application/json`.
- Thời gian theo ISO 8601 (`2026-11-15T09:30:00.000Z`).
- Mã định danh (`id`) là UUID dạng chuỗi.
- Tiền: `product.price` trả về **chuỗi** (`"49.90"`, do Decimal của Prisma); giá trong giỏ hàng, đơn hàng và thanh toán trả về **số**.

### 1.4 Xác thực và phân quyền

- Đăng nhập hoặc đăng ký để nhận JWT, gửi kèm mọi request cần quyền: `Authorization: Bearer <token>`.
- JWT ký HS256, hạn mặc định **1 giờ** và có thể cấu hình ở User Service. Claim nghiệp vụ gồm `sub` và `role` (`USER` hoặc `ADMIN`).
- Mỗi service tự kiểm tra token bằng cùng một `JWT_SECRET` (gateway không kiểm tra token).
- Cột **Quyền** trong các bảng dưới đây: `Public` (không cần token), `User` (token hợp lệ), `Admin` (token có role ADMIN).

### 1.5 Phân trang

Gateway chấp nhận query string tối đa 2048 byte và 32 tham số. Yêu cầu vượt giới hạn trả HTTP 400 với mã `QUERY_LIMIT_EXCEEDED`. API hướng dẫn giới hạn `page` từ 1 đến 10000 và `limit` từ 1 đến 100, tương ứng với các giá trị mặc định 1 và 20.

Các API danh sách dùng `page` (từ 1) và `limit`. Kết quả có dạng:

```json
{ "page": 1, "limit": 20, "total": 57, "totalPages": 3 }
```

Giới hạn `limit` tối đa: products 100, tutorials 100, orders 50, payments 100.

### 1.6 Định dạng lỗi

Các service hiện **chưa dùng chung một định dạng lỗi**. Frontend (`frontend/src/api/real.js`) đã chuẩn hóa tất cả về một thông báo.

| Nguồn | Dạng lỗi |
|---|---|
| user-service | `{ "success": false, "error": { "code": "USER_EXISTS", "message": "…" } }` |
| product, order, tutorial | `{ "message": "…" }`, riêng lỗi validate: `{ "message": "Validation failed", "details": [{ "path": "price", "message": "…" }] }` |
| cart-service | `{ "error": "…" }` |
| payment-service | `{ "success": false, "message": "…", "error": { "code": "…", "message": "…", "requestId": "…", "details": [] } }` |
| gateway (429, 503) | `{ "success": false, "message": "…", "error": { "code": "TOO_MANY_REQUESTS" \| "SERVICE_UNAVAILABLE", … } }` |

### 1.7 Mã trạng thái thường gặp

| Mã | Ý nghĩa |
|---|---|
| 200 / 201 / 204 | Thành công / đã tạo / thành công không có nội dung |
| 400 | Dữ liệu không hợp lệ |
| 401 | Thiếu hoặc sai token |
| 403 | Không đủ quyền (cần Admin) |
| 404 | Không tìm thấy (với dữ liệu của người khác, service trả 404 thay vì 403 để không lộ sự tồn tại) |
| 409 | Xung đột: trùng giá trị duy nhất, vượt tồn kho, sai trạng thái |
| 413 | Body quá lớn (payment-service giới hạn 10 kB) |
| 429 | Vượt giới hạn tần suất của gateway |
| 502 / 503 | Service phía sau lỗi, không phản hồi hoặc quá 10 giây |

### 1.8 Giới hạn tần suất (gateway)

Mặc định **500 request / 15 phút / IP** (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`). Khi đứng sau reverse proxy phải đặt `TRUST_PROXY` đúng số proxy (xem `architechture.md`), nếu không mọi người dùng sẽ bị tính chung một IP.

---

## 2. User Service — `/api/users`

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| POST | `/api/users/register` | Public | Đăng ký, trả luôn token |
| POST | `/api/users/login` | Public | Đăng nhập |
| GET | `/api/users/me` | User | Hồ sơ của chính mình |
| PATCH | `/api/users/me` | User | Cập nhật hồ sơ của chính mình, gồm `fullName`, `phone`, `shippingAddress` và `avatarUrl` tùy chọn. Hồ sơ cũ có thể có địa chỉ `null`. |

### POST `/api/users/register`

```json
{ "fullName": "Nguyen Van A", "email": "a@example.com", "password": "********", "phone": "0901234567", "avatarUrl": null }
```

Bắt buộc: `fullName`, `email`, `password`. Thành công `201`:

```json
{
  "success": true,
  "data": {
    "id": "3f2b8c1e-6a4d-4e0b-9d57-1c2a3b4c5d6e",
    "email": "a@example.com",
    "fullName": "Nguyen Van A",
    "phone": "0901234567",
    "avatarUrl": null,
    "role": "USER",
    "token": "<jwt>"
  }
}
```

Lỗi: `400 VALIDATION_ERROR` (thiếu trường), `409 USER_EXISTS` (email đã đăng ký).

### POST `/api/users/login`

Body `{ "email", "password" }`. Thành công `200` có cùng cấu trúc `data` như đăng ký. Lỗi: `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`.

### GET `/api/users/me`

`200` → `{ "success": true, "data": { id, email, fullName, phone, avatarUrl, role, … } }`. Lỗi: `401`, `404 USER_NOT_FOUND`.

### PATCH `/api/users/me`

Body (tùy chọn từng trường): `fullName`, `phone`, `avatarUrl`. Không thể đổi `email`, `role` qua API này. `200` → `{ "success": true, "data": <user> }`.

---

## 3. Product Service — `/api/products`, `/api/categories`

### 3.1 Sản phẩm

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/products` | Public | Danh sách, lọc, sắp xếp, phân trang |
| GET | `/api/products/:id` | Public | Chi tiết |
| POST | `/api/products` | Admin | Tạo |
| PATCH | `/api/products/:id` | Admin | Sửa một phần |
| DELETE | `/api/products/:id` | Admin | Xóa (`204`) |

**Query của danh sách**

| Tham số | Mặc định | Ghi chú |
|---|---|---|
| `page` | 1 | ≥ 1 |
| `limit` | 20 | 1–100 |
| `search` | — | Tìm trong tên, SKU, mô tả (không phân biệt hoa thường) |
| `category` | — | **Slug** (`development-boards`) hoặc UUID của danh mục |
| `minPrice`, `maxPrice` | — | Số ≥ 0 |
| `inStock` | — | `true` (còn hàng) hoặc `false` (hết hàng) |
| `sortBy` | `createdAt` | `createdAt`, `name`, `price`, `stock` |
| `sortOrder` | `desc` | `asc`, `desc` |

**Response danh sách** (`data` và `items` giống hệt nhau, giữ cả hai để tương thích frontend):

```json
{
  "data": [ { "id": "…", "name": "ESP32 Development Board", "slug": "esp32-development-board",
              "sku": "ESP32-DEVKIT", "description": "…", "price": "199000.00", "stock": 25,
              "imageUrl": "https://…", "categoryId": "…",
              "category": { "id": "…", "name": "Development Boards", "slug": "development-boards" },
              "createdAt": "…", "updatedAt": "…" } ],
  "items": [ "…giống data…" ],
  "pagination": { "page": 1, "limit": 20, "total": 3, "totalPages": 1 }
}
```

**Body tạo sản phẩm** (`POST`): 

| Trường | Bắt buộc | Quy tắc |
|---|---|---|
| `name` | có | 1–180 ký tự |
| `sku` | có | 1–80 ký tự, tự chuyển chữ HOA, duy nhất |
| `price` | có | Số > 0 |
| `stock` | không | Số nguyên ≥ 0, mặc định 0 |
| `description` | không | Tối đa 5000 ký tự |
| `imageUrl` | không | URL HTTP(S), `null` hoặc chuỗi rỗng để bỏ ảnh. Khi PATCH, bỏ trường để giữ ảnh hiện có. |
| `imageJpeg` | không | Dữ liệu JPEG dạng base64 (tối đa 96 KiB trước khi mã hóa, tối đa 800 × 800 pixel). Nếu có, tệp này thay thế ảnh cũ hoặc URL. |

API trả ảnh tải lên ở `GET /api/products/:id/image` với kiểu `image/jpeg`. DTO công khai và DTO quản trị trả đường dẫn này qua `imageUrl` để các màn hình sử dụng chung. Dữ liệu ảnh được lưu riêng trong Product DB và không đi kèm phản hồi danh sách.
| `categoryId` | không | UUID danh mục có tồn tại, hoặc `null` |
| `slug` | không | Mặc định sinh từ `name` |

`PATCH` nhận các trường trên (đều tùy chọn) và yêu cầu ít nhất một trường.

Lỗi: `400` (validate, danh mục không tồn tại), `404 Product was not found`, `409` (trùng SKU hoặc slug).

### 3.2 Danh mục

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/categories` | Public | Mảng danh mục kèm `productCount` |
| GET | `/api/categories/:id` | Public | Chi tiết |
| POST | `/api/categories` | Admin | Tạo `{ name, slug?, description? }` |
| PATCH | `/api/categories/:id` | Admin | Sửa |
| DELETE | `/api/categories/:id` | Admin | Xóa (sản phẩm thuộc danh mục được đặt `categoryId = null`) |

---

## 4. Cart Service — `/api/cart`

Tất cả endpoint cần token (`User`). Mỗi người dùng có đúng một giỏ hàng, tự tạo khi thêm sản phẩm đầu tiên. Giá và tên sản phẩm luôn được lấy mới từ product-service khi đọc giỏ.

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/cart` | Xem giỏ hàng |
| POST | `/api/cart/items` | Thêm sản phẩm (cộng dồn nếu đã có) |
| PATCH | `/api/cart/items/:itemId` | Đặt lại số lượng |
| DELETE | `/api/cart/items/:itemId` | Xóa một dòng, trả về giỏ hàng mới |
| DELETE | `/api/cart` | Xóa toàn bộ (`204`) |

**Body thêm:** `{ "productId": "<id>", "quantity": 2 }` (`quantity` nguyên 1–999). **Body sửa:** `{ "quantity": 3 }`.

**Response giỏ hàng** (GET và mọi thao tác thêm/sửa/xóa dòng):

```json
{
  "id": "…",
  "items": [
    {
      "id": "<itemId>",
      "productId": "…",
      "quantity": 2,
      "product": { "id": "…", "name": "ESP32 Development Board", "price": 199000, "stock": 25,
                   "imageUrl": "https://…", "category": { "name": "Development Boards" } },
      "subtotal": 398000
    }
  ],
  "total": 398000
}
```

Lỗi thường gặp gồm `400` khi body sai, `404` khi sản phẩm hoặc dòng giỏ không tồn tại và `409` khi vượt lượng hàng khả dụng. Khi đọc giỏ, dòng của sản phẩm ngừng kinh doanh hoặc đã bị xóa được trả với `product.available: false` để người dùng có thể xóa dòng đó.

---

## 5. Quản lý cửa hàng và đơn hàng

| Method | Endpoint | Quyền và hành vi |
|---|---|---|
| GET | `/api/products/admin` | Admin. Danh sách có cả sản phẩm đã ẩn, lọc `search`, `category`, `stockStatus=out\|low\|available` và sắp xếp. |
| GET | `/api/products/admin/:id` | Admin. Chi tiết dùng để chỉnh sửa cả sản phẩm đã ẩn. |
| GET | `/api/products/admin/summary` | Admin. Tổng sản phẩm đang kinh doanh, sắp hết và hết hàng. |
| PATCH | `/api/products/:id` | Admin. Sửa thông tin, `isActive` và `lowStockThreshold`. |
| DELETE | `/api/products/:id` | Admin. Chuyển sang ngừng kinh doanh. Snapshot trong đơn cũ vẫn dùng được. |
| GET / POST | `/api/products/:id/inventory` | Admin. Đọc lịch sử phân trang hoặc ghi `{ delta, reason, expectedStock? }`. `expectedStock` bảo vệ điều chỉnh theo số lượng đã đọc. |
| POST | `/api/orders` | User. Body `{ paymentMethod: "ONLINE" hoặc "COD" }`, mặc định `ONLINE`. Có thể gửi `Idempotency-Key` dạng UUID. Order đọc hồ sơ từ User Service. Hồ sơ thiếu thông tin nhận hàng trả `409` trước khi giữ kho. Các trường địa chỉ cũ được nhận để tương thích request nhưng thông tin lưu lấy từ hồ sơ. |
| GET | `/api/orders`, `/api/orders/:id` | User xem đơn của mình. Admin có thể xem chi tiết mọi đơn. |
| GET | `/api/orders/all` | Admin. Phân trang, lọc `search` theo đầu mã đơn, `status`, `userId`, `from` và `to` dạng ISO 8601. |
| PATCH | `/api/orders/:id/status` | Admin. Body `{ status }`, chuyển theo state machine. |
| PATCH | `/api/orders/:id/reject` | Admin. Body `{ reason }`, chỉ áp dụng trước khi duyệt. |
| PATCH | `/api/orders/:id/cancel` | Chủ đơn hoặc Admin. Chỉ hủy trạng thái phù hợp trước khi giao. |
| GET | `/api/orders/report?year=2026&month=12` | Admin. Doanh thu, xu hướng năm, trạng thái tháng, top sản phẩm và đơn gần đây. |
| GET | `/api/products/:id/reviews` | Public. Chỉ review hiển thị. Lọc `rating`, `sort`, `page`, `limit`. Trả cả trung bình và phân bố sao. |
| POST | `/api/products/:id/reviews` | User đã mua với đơn hoàn thành. Body `{ rating, content }`. Một bản ghi mỗi user/sản phẩm. |
| GET / PATCH / DELETE | `/api/products/:id/reviews/mine` | User đọc, sửa hoặc ẩn đánh giá của mình. |
| GET | `/api/products/admin/reviews` | Admin. Lọc điểm, nội dung, trạng thái và thời gian. Kèm lịch sử kiểm duyệt gần nhất. |
| PATCH | `/api/products/admin/reviews/:id` | Admin. Body `{ status: "HIDDEN" hoặc "VISIBLE", reason }`. |

Giá của từng dòng đơn được chụp lúc checkout. Order lưu bước đang thực hiện trước khi gọi Product hoặc Payment. Batch giữ hàng khóa theo mã đơn, kiểm tra tồn kho trong transaction của Product và ghi lịch sử thay đổi. Có thể thử lại các bước còn dang dở. Giỏ chỉ xóa các dòng còn khớp snapshot đã mua.

Checkout cùng tài khoản và cùng bản chụp giỏ dùng lại đơn đang xử lý hoặc đã được xác nhận, kể cả khi hai tab gửi khóa checkout khác nhau. Nếu giao dịch cũ đã thất bại hoặc đã hủy và đã giải phóng tồn, khách có thể dùng khóa mới để đặt lại giỏ. Yêu cầu lặp lại với cùng khóa tiếp tục dùng đơn gắn với khóa đó.

Trạng thái đơn từ `PENDING` sang `PAID` (chờ duyệt) hoặc `PAYMENT_FAILED`. Đơn đã thanh toán tiếp tục `APPROVED → PROCESSING → SHIPPED → DELIVERED`, hoặc đi từ `APPROVED` thẳng sang `SHIPPED` khi bỏ qua bước chuẩn bị. Đơn mới hết hàng có thể được ghi `REJECTED`. API trả riêng `paymentStatus`, `shippingStatus`, `processing`, `history` và `rejectionReason`. Nếu yêu cầu hủy đã được ghi nhưng chưa hoàn tiền hoặc hoàn kho xong, order tiếp tục xử lý nền và phản hồi có thể là `502`.

Đơn `COD` chuyển sang `AWAITING_APPROVAL` sau khi giữ kho, với `paymentStatus: PENDING`. Admin duyệt bằng API trạng thái hiện có, rồi xác nhận `DELIVERED` để đồng thời ghi nhận `paymentStatus: SUCCESS` và thời điểm hoàn thành. Đơn COD bị hủy hoặc từ chối được hoàn tồn và ghi `paymentStatus: CANCELLED`. Order tự ghi trạng thái thu tiền mô phỏng của COD trong Order DB.

Doanh thu chỉ lấy đơn `DELIVERED` và giá snapshot. Biểu đồ tháng dùng `completedAt` theo múi giờ `Asia/Ho_Chi_Minh`. Tổng doanh thu bao gồm cả đơn hoàn thành cũ thiếu ngày hoàn thành. Các đơn này được đếm riêng và chưa phân bổ vào biểu đồ tháng.

## 6. Thanh toán và vận chuyển mô phỏng

`GET /api/payments` và `GET /api/payments/:id` giữ quyền đọc theo chủ sở hữu hoặc Admin. `POST /api/payments/:id/refund` cho Admin đi qua bước hủy đơn của Order Service để giữ đồng bộ kho và thanh toán. Trạng thái `SUCCESS`, `FAILED`, `REFUNDED` mô tả kết quả demo.

Các endpoint dưới đây được gọi giữa các service qua `X-Internal-Key`. Gateway không chuyển các route `/internal`.

| Endpoint | Caller và dữ liệu |
|---|---|
| `POST /internal/payments` | Order → Payment. Body `{ orderId, userId, amount, clientIp? }` lấy dữ liệu nghiệp vụ từ đơn đã lưu. Trả giao dịch của provider theo mã đơn. |
| `GET /api/payments/vnpay/ipn` | Callback VNPAY Sandbox qua Gateway. Xác minh chữ ký, mã giao dịch, merchant và số tiền. |
| `GET /api/payments/vnpay/return` | Kiểm tra kết quả điều hướng rồi đưa trình duyệt về chi tiết đơn. |
| `POST /internal/payments/:id/refund` | Order → Payment. Hoàn tiền mô phỏng và trả lại kết quả đã ghi nếu yêu cầu được gửi lại. |
| `POST /internal/products/stock/reserve` | Order → Product. Body `{ orderId, items }`. Giữ toàn bộ dòng hoặc rollback. |
| `POST /internal/products/stock/confirm` | Order → Product. Body `{ orderId }`. Xác nhận đang giữ khi duyệt đơn. |
| `POST /internal/products/stock/release` | Order → Product. Body `{ orderId, items, legacy? }`. Giải phóng một lần theo mã đơn. |
| `POST /internal/cart/checkout` | Order → Cart. Body `{ userId, items }`, mỗi item gồm `id`, `quantity`, `updatedAt` để nhận diện dòng giỏ chưa bị thay đổi. |
| `GET /internal/orders/purchase` | Product → Order. Query `userId`, `productId`. Trả `{ verified }` khi có đơn hoàn thành. |

Khi bật Sandbox, Payment có thể trả `PENDING` cùng `paymentUrl` và `expiresAt`. `POST /api/orders` có thể trả thêm `paymentUrl` để frontend chuyển tới VNPAY. Chủ đơn có thể dùng `GET /api/payments/:id` để lấy lại link còn hạn. Callback được bật theo cấu hình provider. [Thiết lập demo VNPAY](vnpay-sandbox.md)

Order gọi thêm `GET /api/users/me` tại User Service bằng JWT của người đặt. Dịch vụ lấy họ tên, điện thoại và địa chỉ từ hồ sơ đã được xác thực, rồi lưu bản chụp theo đơn. `USER_SERVICE_URL` cấu hình riêng cho Compose và Render.

## 7. Tutorial Service — `/api/tutorials`

Bài hướng dẫn kỹ thuật IoT, có thể gắn với một sản phẩm. Các endpoint đọc là công khai và **chỉ trả bài đã xuất bản** (`isPublished = true`).

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/tutorials` | Public | Danh sách bài đã xuất bản |
| GET | `/api/tutorials/product/:productId` | Public | Bài hướng dẫn của một sản phẩm |
| GET | `/api/tutorials/slug/:slug` | Public | Theo slug |
| GET | `/api/tutorials/:id` | Public | Theo id |
| POST | `/api/tutorials` | Admin | Tạo |
| PATCH | `/api/tutorials/:id` | Admin | Sửa một phần |
| DELETE | `/api/tutorials/:id` | Admin | Xóa (`204`) |

**Query danh sách:** `page` (1), `limit` (20, tối đa 100), `search`, `productId` (UUID), `category`, `difficulty` (`Beginner` / `Intermediate` / `Advanced`), `sortBy` (`createdAt`, `title`, `readTime`, `updatedAt`; mặc định `createdAt`), `sortOrder` (`desc`). Response `{ "data", "items", "pagination" }` giống sản phẩm.

**Đối tượng bài hướng dẫn:**

```json
{
  "id": "…", "title": "Đọc cảm biến DHT22 bằng ESP32", "slug": "doc-cam-bien-dht22-bang-esp32",
  "excerpt": "…", "content": "…nội dung đầy đủ…", "imageUrl": null, "videoUrl": null,
  "productId": "…", "category": "Sensors", "difficulty": "Beginner", "readTime": 8,
  "materials": [{ "name": "ESP32 DevKit V1", "quantity": 1, "sku": "MQTT-ESP32-DEVKIT-V1", "productId": "…" }],
  "isPublished": true, "authorName": "mQTT Team", "createdAt": "…", "updatedAt": "…"
}
```

**Body tạo:** bắt buộc `title` (≤ 180) và `content` (≤ 200000); tùy chọn `slug`, `excerpt` (≤ 1200), `imageUrl`, `videoUrl`, `productId`, `category`, `difficulty`, `readTime` (0–180 phút), `isPublished` (mặc định `false`), `authorName`. Lỗi: `400`, `404 Tutorial was not found`, `409` (trùng slug).

---

## 8. Endpoint vận hành

| Đường dẫn | Dịch vụ | Mục đích |
|---|---|---|
| `GET /health` | mọi service và gateway | Liveness, trả `{ "status": "ok" }` |
| `GET /ready` | gateway, product, tutorial, payment | Readiness (kiểm tra kết nối DB) |
| `GET /services/health` | gateway | Gom trạng thái của cả 6 service (`UP` / `DEGRADED` / `DOWN`), trả `207` nếu có service lỗi |
| `GET /` | gateway | Thông tin gateway và danh sách service |

Các endpoint này **không nằm dưới `/api`** nên nginx của frontend không chuyển tiếp chúng ra Internet. Chỉ truy cập được từ trong mạng Docker, hoặc qua cổng 8080 khi chạy local với `compose.override.yaml`. Không được publish cổng gateway trên server production.

---

## 9. Bảng phân quyền tổng hợp

| Tài nguyên | Public | User | Admin |
|---|---|---|---|
| Đăng ký, đăng nhập | ✔ | | |
| Hồ sơ cá nhân (`/users/me`) | | ✔ | ✔ |
| Xem sản phẩm, danh mục, bài hướng dẫn đã xuất bản | ✔ | ✔ | ✔ |
| Tạo, sửa, xóa sản phẩm, danh mục, bài hướng dẫn | | | ✔ |
| Giỏ hàng | | ✔ (của mình) | ✔ (của mình) |
| Đặt hàng, xem, hủy đơn | | ✔ (của mình) | ✔ (tất cả)* |
| Xem thanh toán | | ✔ (của mình) | ✔ (tất cả) |
| Hoàn tiền | | | ✔ |

\* Admin xem mọi đơn qua `GET /api/orders/all` và `GET /api/orders/:id`, hủy được mọi đơn, và chuyển trạng thái `SHIPPED` / `DELIVERED`.

## 10. Triển khai bản cập nhật và kiểm thử

1. Sao lưu dữ liệu theo từng database. Triển khai đồng bộ Product, Cart, Order, Payment và Tutorial vì hợp đồng nội bộ thay đổi. `docker compose up -d --build` chạy migration qua entrypoint từng service. Với môi trường local không dùng Docker, chạy `prisma migrate deploy` và `prisma generate` tại Product, Order, Tutorial theo biến môi trường của từng service trước khi khởi động.
2. Dùng tài khoản quản trị đã có quyền truy cập. Chạy `node tools/import-catalog.mjs --api http://localhost:8081/api --email <admin-email>` để đồng bộ catalog. Script giữ tồn kho hiện hữu của SKU đã có và gắn ID sản phẩm vào từng dòng linh kiện hướng dẫn. Dùng `--only products --skus <sku1,sku2>` để giới hạn lần nhập theo SKU, hoặc thêm `--dry-run` để xem thao tác dự kiến.
3. Catalog gồm video đã đối chiếu qua YouTube oEmbed. Để lấy lựa chọn mới qua YouTube Data API v3, đặt biến `YOUTUBE_API_KEY` trong shell rồi chạy `node tools/youtube-fetch.mjs`. Sau khi chọn chỉ mục `chosen`, chạy lại importer với `--only tutorials`. API key ở công cụ CLI, còn trình duyệt phát video qua iframe YouTube. Nếu thiếu kết quả mới, importer giữ video hiện hữu hoặc dùng video chuẩn bị sẵn cho bài mới.
4. Kiểm thử tích hợp trên database local biệt lập, với demo payment luôn thành công. Đặt `TEST_API_URL`, `TEST_ADMIN_EMAIL` và `TEST_ADMIN_PASSWORD` rồi chạy `node tools/test-store.mjs`. Script tạo dữ liệu kiểm thử và giữ chúng trong database test.
5. Quét văn bản bằng `node tools/audit-stored-content.mjs` sau khi đặt một hoặc nhiều biến `AUDIT_PRODUCT_DB_URL`, `AUDIT_TUTORIAL_DB_URL` và `AUDIT_USER_DB_URL`. Ưu tiên quyền DB chỉ đọc. Báo cáo gồm ID, tên trường và dấu hiệu nghi ngờ. Kết quả có thể chứa văn bản hợp lệ cần xem xét. Khi cần ẩn review, dùng màn kiểm duyệt có lý do và lịch sử.
6. Đơn lịch sử chỉ có `updatedAt` cần đối soát trước khi gán ngày hoàn thành. Migration đặt dấu `legacyStock` để giữ cách hoàn kho một lần cho các đơn cũ. Trường hợp lượng giữ hàng cũ chưa từng được ghi theo mã đơn cần đối soát riêng trước khi điều chỉnh.
