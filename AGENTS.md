# Làm việc với mQTT Microservices Web

- Khi bắt đầu phiên mới hoặc tiếp tục sau khi ngữ cảnh bị rút gọn, đọc [tiến độ và bàn giao](docs/progress.md) trước. Sau đó đọc [kiến trúc và quyết định](docs/architechture.md), [hợp đồng API](docs/api-design.md) và [bảo mật](docs/security-plan.md) ở phần liên quan.
- Trước khi sửa, kiểm tra Git status và đối chiếu tài liệu với router, middleware, service, Prisma schema, migration, frontend caller và test thực tế. Nếu có mâu thuẫn, ghi nhận chênh lệch. Giữ các quyết định đã thống nhất và hỏi người dùng trước khi thay đổi chúng.
- Chỉ sửa trong project, ưu tiên thay đổi nhỏ, tái sử dụng code hiện có và giữ thay đổi chưa commit của người khác. Thanh toán, hoàn tiền và giao hàng là mô phỏng. Checkout chỉ cần dữ liệu nghiệp vụ của đơn demo.
- Giữ REST, Gateway, ranh giới database theo service và hợp đồng API tương thích khi có thể. Không tự thêm broker, đổi nền tảng, nối thẳng sang database của service khác hoặc thay thế dữ liệu hiện có.
- Sau mỗi giai đoạn, cập nhật [tiến độ và bàn giao](docs/progress.md) với phạm vi, file chính, API/migration, kiểm chứng thực tế, vấn đề còn mở và bước tiếp theo. Cập nhật tài liệu chuyên đề khi hành vi đổi.
- Chỉ ghi tên biến môi trường và placeholder trong tài liệu. Không ghi giá trị bí mật, thông tin xác thực, dữ liệu cá nhân hoặc payload độc hại.
