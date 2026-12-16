# Tiến độ và bàn giao cho phiên sau

Cập nhật theo phiên ngày 14/12/2026. Dùng file này làm điểm vào sau khi đổi phiên, đổi Reasoning Effort hoặc mất ngữ cảnh. Quy trình áp dụng cho agent được lưu trong [AGENTS.md](../AGENTS.md). Phần dưới ghi kết quả của phiên trước và tình trạng bàn giao, không phải log triển khai lên môi trường của nhóm.

## Đọc trước khi tiếp tục

1. Kiểm tra `git status --short`, diff và các file mới. Baseline trước audit đã có thay đổi của người dùng ở `README-vi.md`. Giữ thay đổi đó và các thay đổi phát sinh của nhóm.
2. Đọc [kiến trúc và quyết định](architechture.md), [API](api-design.md), [bảo mật](security-plan.md). Đối chiếu với source thực tế trước khi dùng tên trường, route, hành vi hoặc trạng thái trong tài liệu.
3. Chọn bước còn mở theo phạm vi người dùng giao. Thanh toán, hoàn tiền và giao hàng ở mức demo. Giữ REST, database theo service, stack hiện tại và giao diện User khi có thể. Việc đổi các quyết định đã thống nhất cần người dùng xác nhận.
4. Khi ghi tiến độ mới, phân biệt **đã triển khai**, **đã kiểm chứng**, **chưa kiểm chứng** và **còn mở**. Không ghi giá trị thông tin xác thực, log chứa dữ liệu riêng tư hoặc nội dung nguy hại.

## Deploy online ngày 15/12/2026

- Đã tạo dự án Firebase Hosting `mqtt-linhkien-btl-demo` và xác nhận site mặc định. Đã cài plugin Neon cho Codex, đăng nhập Neon CLI và xác nhận dự án, tổ chức, nhánh được chỉ định. Đã tạo sáu database và role riêng trên Neon, kiểm tra role có quyền migration ở database sở hữu và không kết nối chéo sáu database ứng dụng.
- Người dùng chọn bảy Web Service Render Free, bỏ OTP và duyệt push nhánh `deploy/render-demo`. Cấu hình Blueprint, khóa giữa các service, giới hạn query của Gateway và rewrite SPA đã có trong [hướng dẫn triển khai](deploy-online.md). Chỉ stage thay đổi deployment. Giữ các chỉnh sửa localhost và catalog cũ trong working tree.
- Bảy Web Service Render Free đang chạy commit `dcf983a559db2aecab2a754e220ae6ee0961ebf8` từ nhánh `deploy/render-demo`. Gateway ở `https://mqtt-linhkien-btl-gateway-dr99.onrender.com`, frontend ở `https://mqtt-linhkien-btl-demo.web.app`. Auto Deploy và Blueprint Auto Sync đều tắt. Neon MCP đăng nhập OAuth và đã đọc danh sách database đúng nhánh. Tổ chức Neon dùng gói Free.
- Đã kiểm chứng 9 migration trên sáu database bằng kết nối pooled, 103 bài kiểm thử và `docker compose config --quiet`. Gateway báo sáu service sẵn sàng, chặn query quá giới hạn và cho phép CORS từ Firebase. Gọi thẳng API nghiệp vụ của sáu service đều trả 403. Đã nhập 51 SKU và 17 hướng dẫn có ảnh, video và vật tư.
- Chromium kiểm tra cuộn tới cuối catalog, ảnh linh kiện, mở URL hướng dẫn trực tiếp, nhúng iframe YouTube và đăng nhập quản trị. Smoke test online đọc được Order và Payment, thêm một món qua luồng Cart → Product rồi dọn lại giỏ thử. Việc phát hết video và tạo đơn hàng trên dữ liệu online chưa được kiểm tra. Khi cập nhật, theo [hướng dẫn triển khai thủ công](deploy-online.md).

## Chuyển Render sang Docker

- Render đã build và chạy cả bảy Web Service bằng Docker, giữ service ID, URL, gói Free, nhóm biến môi trường và nhánh Neon cũ. Các bản deploy là Tutorial `9acaa27`, năm service nghiệp vụ còn lại `0dd76bf` và Gateway `897c6ac`. Mỗi lần chuyển đều xem trước Blueprint và chỉ duyệt cập nhật runtime hoặc context trên service hiện có. Auto Deploy và Auto Sync vẫn tắt.
- Đã chạy lại 103 bài kiểm thử, `docker compose config --quiet` và build đủ bảy image backend trên máy local. Lượt build song song ban đầu gặp timeout npm, còn các lượt build lại tuần tự thành công. Cấu hình Compose sau khi phân giải giống bản cũ ngoài mục build. Thay đổi tập trung vào Dockerfile, build context và lệnh khởi động. Render tự build image từ Git. [Cấu hình deploy](deploy-online.md)
- Sau khi Gateway lên Docker, cả sáu service nghiệp vụ trả 200 ở `/health` và 403 khi gọi thẳng API. Chromium từ site Firebase xác nhận CORS, catalog 51 linh kiện, cuộn hết danh sách, iframe YouTube, giới hạn query và đăng nhập quản trị. Kiểm tra REST trực tuyến đọc được đơn và thanh toán, thêm món qua Cart → Product rồi dọn món thử khỏi giỏ.

## Ảnh linh kiện trong quản trị

- Form Sản phẩm có chọn tệp, xem trước, thay và bỏ ảnh. Product Service dùng trường `imageJpeg` trên API ghi hiện có và trả ảnh qua `GET /api/products/:id/image`. Migration `20261215000100_product_images` thêm bảng riêng trong Product DB. Ảnh theo SKU tiếp tục làm ảnh dự phòng.
- Đã chạy 22 test Product, build Vite và kiểm thử với PostgreSQL 16 biệt lập. API đã kiểm chứng tạo, giữ, thay, chuyển sang URL, bỏ ảnh và quyền Admin.
- Đã áp dụng migration lên Product DB Neon, deploy Product Service Docker trên Render từ commit `9878d49` và phát hành Firebase Hosting. Chromium đã đăng nhập Admin, tạo sản phẩm với tệp ảnh, kiểm tra ảnh tải được ngoài cửa hàng, thay ảnh và bỏ ảnh. Sản phẩm thử đã được dọn sau kiểm chứng.

## Mốc theo giai đoạn

| Mốc | Trạng thái | File hoặc nhóm chức năng chính |
|---|---|---|
| Audit và chốt phạm vi | Hoàn thành. Người dùng duyệt kế hoạch và xác nhận thanh toán/giao hàng demo, danh sách linh kiện đầy đủ theo bài, ảnh và YouTube. | [Kiến trúc](architechture.md) · [Bảo mật](security-plan.md) |
| Nền tảng và migration | Đã triển khai. Bảo vệ đường thanh toán ở Payment, giới hạn input và cổng Gateway dev. Vá Vite lên 6.4.6, React Router lên 7.18.5, proxy middleware lên 3.0.11, Zod lên 4.6.6 ở Cart/Order/Product/Tutorial; Tutorial có lockfile. | [Gateway](../api-gateway/src/) · [Payment](../services/payment-service/src/) · các manifest và lockfile liên quan |
| Sản phẩm, kho, đơn và doanh thu | Đã triển khai. Ẩn sản phẩm, bảo vệ danh mục, reserve theo mã đơn, ledger, ghi bước chờ ở Order, duyệt/từ chối, hoàn tiền/hoàn kho và tổng hợp doanh thu backend. | [Product migration](../services/product-service/prisma/migrations/20261214000200_store_management/migration.sql) · [Order migration](../services/order-service/prisma/migrations/20261214000300_store_management/migration.sql) · [API quản trị](api-design.md#5-quản-lý-cửa-hàng-và-đơn-hàng) |
| Review và màn User/Admin | Đã triển khai layout `/admin`, sản phẩm, danh mục, kho, đơn, kiểm duyệt và báo cáo. User có chi tiết đơn, lịch sử, tồn và review của người mua đã hoàn thành. | [Router SPA](../frontend/src/App.jsx) · [Review routes](../services/product-service/src/routes/review.routes.js) |
| Tutorial | Đã triển khai danh sách vật tư cho 17 chủ đề, liên kết SKU/ID, hình minh họa và YouTube click-to-play. Metadata video cơ sở được đối chiếu qua YouTube oEmbed. Tùy chọn lấy lựa chọn mới qua Data API v3 bằng công cụ CLI. | [Tutorial migration](../services/tutorial-service/prisma/migrations/20261214000100_tutorial_materials/migration.sql) · [Catalog](../catalog/tutorial-topics.json) · [Video CLI](../tools/youtube-fetch.mjs) |
| Kiểm thử và bàn giao | Hoàn thành kiểm thử biệt lập và lưu mốc vào repo. Triển khai Docker và import vào database của nhóm còn mở. | [Test tích hợp](../tools/test-store.mjs) · [Hướng dẫn](api-design.md#10-triển-khai-bản-cập-nhật-và-kiểm-thử) |
| Deploy localhost để người dùng kiểm thử | Đã chạy bản build frontend, Gateway và sáu service trên Windows ở `http://127.0.0.1:18082`. PostgreSQL 16 có schema mới dành cho lần deploy này. Đã áp dụng migration, tạo Admin cục bộ, nhập catalog và xác minh qua HTTP lẫn Chromium. | [Chi tiết deploy localhost](#deploy-localhost-cho-kiểm-thử-thủ-công) |

## Deploy localhost cho kiểm thử thủ công

- Frontend ở `http://127.0.0.1:18082`, Gateway và các service chạy trên loopback. Tiến trình giữ stack và cấu hình tạm nằm trong `.git/localhost-deploy/`. PostgreSQL cục bộ dùng schema hậu tố `_localhost` tách khỏi dữ liệu của các lượt test trước. Phạm vi này chỉ phục vụ biến thể localhost, giữ cùng ranh giới dữ liệu theo service ở tầng ứng dụng.
- Build và deploy Compose đã thử hai lần. Cài dependency trong Docker gặp `EIDLETIMEOUT` khi truy cập npm registry. Cổng `8081` cũng đang được một tiến trình khác sử dụng. Bản đang chạy dùng Node.js và bản build Vite phục vụ cục bộ. Docker chưa được xác nhận chạy toàn bộ stack.
- Kiểm chứng trên bản đang chạy gồm HTTP mở trang chính, Admin, tutorial và hai ảnh. Đăng nhập Admin và đọc các API quản trị trả thành công. Catalog có 39 sản phẩm và 17 tutorial. Chromium mở Dashboard, hiển thị danh sách linh kiện và tạo iframe YouTube khi bấm phát. Kết quả kiểm chứng này chưa đặt đơn thử vào dữ liệu bàn giao.
- Bước tiếp theo là kiểm thử thủ công theo nghiệp vụ trên localhost. Khi cần chạy qua Docker hoặc triển khai vào dữ liệu của nhóm, làm tiếp theo [hướng dẫn triển khai](api-design.md#10-triển-khai-bản-cập-nhật-và-kiểm-thử).

## Bằng chứng đã có

- Kiểm chứng trước triển khai gồm đọc source/lockfile, `node --check` cho 118 JS/MJS và bộ test Order báo 29 mục qua. Các phát hiện trước triển khai được giữ tại [security-plan.md](security-plan.md).
- Sau triển khai, build Vite thành công và `node --test` báo 101 mục qua trên Gateway, Order, Payment, Product, Tutorial, gồm hai file helper được test runner tính vào. Lượt kiểm tra cú pháp báo 125 JS/MJS đạt và Compose config phân giải thành công.
- Tất cả sáu service đã chạy migration trên PostgreSQL 16 biệt lập. Smoke test qua Gateway thật kiểm tra tranh món cuối, retry checkout, quyền Admin và chủ đơn, chuyển trạng thái, review, hoàn kho một lần, doanh thu và lịch sử sau khi ẩn sản phẩm. Import trên DB test có 39 sản phẩm catalog, 17 hướng dẫn và liên kết linh kiện qua SKU.
- Chromium kiểm tra ảnh danh mục, danh sách vật tư, tạo iframe YouTube khi bấm phát, bảng Admin và checkout demo. Lượt này không xác nhận thời lượng phát video bên thứ ba. Công cụ dry-run chạy trên ba schema test và chỉ xuất metadata của bản ghi được đánh dấu.
- Lúc kiểm chứng, Docker daemon chưa chạy. Chưa có bằng chứng chạy container end-to-end, chạy trên DB nhóm, import vào dữ liệu nhóm hoặc gọi Data API v3 bằng khóa của nhóm. Repo chưa có lệnh lint/type-check dùng chung.
- Phiên lưu tài liệu đối chiếu router, schema, operation, cấu hình và kiểm tra 67 liên kết nội bộ trong 5 file Markdown. Kiểm tra liên kết, rà mẫu secret và `git diff --check` đều đạt. Kết quả runtime ở trên thuộc phiên triển khai trước.

## Việc tiếp theo theo thứ tự

1. **Xác minh môi trường hiện tại.** Kiểm tra Docker, digest/phiên bản migration và cấu hình theo nguồn hiện tại. Chuẩn bị sao lưu DB nhóm trước bước có ghi dữ liệu.
2. **Triển khai và chạy smoke test trong phạm vi được cấp phép.** Triển khai cùng đợt Product, Cart, Order, Payment và Tutorial vì có thay đổi hợp đồng liên service. Chạy test tích hợp trên DB thử nghiệm. Đối soát đơn cũ có trạng thái kho hoặc thời điểm hoàn thành chưa rõ.
3. **Đồng bộ catalog có chủ đích.** Chạy importer dry-run trước, rồi import vào DB đích khi có quyền. Xem lại video theo từng bài nếu thay lựa chọn qua Data API v3. [Các lệnh triển khai](api-design.md#10-triển-khai-bản-cập-nhật-và-kiểm-thử)
4. **Theo dõi các mục bảo mật chưa đóng.** Kiểm tra proxy và JWT trong topology đích, rà advisory gián tiếp và chạy dry-run với nguồn dữ liệu đã được cấp phép. [Danh sách mở](security-plan.md#vấn-đề-còn-mở)
5. **Cập nhật mốc ở file này ngay sau khi xong một bước.** Ghi lệnh, môi trường và kết quả thật. Nếu có lỗi hoặc chưa thể chạy, ghi blocker cùng bước tiếp theo thay vì đánh dấu hoàn thành.

## Mẫu ghi mốc mới

- **Ngày và phạm vi**
- **Trạng thái** đã triển khai / đã kiểm chứng / chưa kiểm chứng / còn mở
- **File chính, API và migration**
- **Lệnh chạy, môi trường và kết quả**
- **Ảnh hưởng, quyết định và bước tiếp theo**
