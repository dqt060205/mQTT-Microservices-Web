# Tài liệu Tinh chỉnh Giao diện — `frontend`

Các chỉnh sửa giao diện gọn nhẹ, vừa sức với bài tập lớn đã thực hiện trong `frontend/`:

1. **Làm sạch màu sắc & đổ bóng thẻ (`src/styles.css`, `src/starter.css`)**:
   - Đổi bảng màu sang tông xanh đen hiện đại (`#0f172a` / `#1e293b`) và nền sáng `#f1f5f9`.
   - Tăng bo góc thẻ (`10px`), thêm đổ bóng nhẹ (`box-shadow`) và hiệu ứng nổi nhẹ khi di chuột (`hover`) cho thẻ sản phẩm, danh mục và bài hướng dẫn.
   - Bổ sung màu nền còn thiếu cho danh mục `.cat-Accessories`.

2. **Tự động thay thế khi ảnh sản phẩm bị lỗi (`src/components/ProductImage.jsx`)**:
   - Bổ sung `onError` để khi URL ảnh không tải được (ví dụ dữ liệu seed mẫu `images.example.com`), giao diện tự chuyển về khung màu kèm icon danh mục thay vì hiện biểu tượng vỡ ảnh.

3. **Cải thiện điều hướng & bố cục cơ bản**:
   - [`Header.jsx`](./src/components/Header.jsx): Đánh dấu màu nổi bật (`active`) cho mục danh mục hoặc trang *Hướng dẫn* đang xem; làm rõ badge số lượng giỏ hàng.
   - [`Home.jsx`](./src/pages/Home.jsx): Thêm icon cho từng ô danh mục và nút dẫn nhanh sang trang *Hướng dẫn* trên Hero banner.
   - [`ProductCard.jsx`](./src/components/ProductCard.jsx): Hiển thị thêm tên danh mục nhỏ gọn phía trên tên sản phẩm.
   - [`App.jsx`](./src/App.jsx): Bổ sung các liên kết điều hướng nhanh dưới chân trang (`Footer`).
