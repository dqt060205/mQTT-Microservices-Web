# Demo checkout với VNPAY Sandbox

Dự án có hai chế độ thanh toán. `demo` dùng provider mô phỏng hiện tại. `vnpay-sandbox` mở trang thanh toán thử nghiệm của VNPAY. Cả hai dùng cùng giỏ hàng, đơn hàng, kho và quy trình quản trị. Provider Sandbox được cố định vào máy chủ Sandbox của VNPAY. Hoàn tiền và giao hàng vẫn được mô phỏng trong đồ án. [Đặc tả PAY của VNPAY](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html)

## Thử trên trang demo VNPAY

Mở trang demo, chọn **Tạo đơn hàng** và dùng dữ liệu test của VNPAY. Trang này chạy với cấu hình merchant của ví dụ. Khi bạn muốn giao dịch quay về website mQTT.iot, hãy đăng ký mã merchant Sandbox riêng. [Trang demo và thẻ test](https://sandbox.vnpayment.vn/apis/vnpay-demo/) · [Đăng ký Sandbox](https://sandbox.vnpayment.vn/devreg/)

## Đăng ký merchant

Trong form Sandbox, đặt tên website là `mQTT.iot` và URL là `https://mqtt-linhkien-btl-demo.web.app`. Điền email bạn quản lý, tự đặt mật khẩu và nhập mã xác nhận hiển thị. VNPAY gửi thông tin kết nối về email đăng ký. [Form đăng ký merchant Sandbox](https://sandbox.vnpayment.vn/devreg/)

VNPAY có API refund ở môi trường Sandbox để kiểm thử với merchant được cấp quyền. Merchant production dùng cho giao dịch và hoàn tiền thật, theo quy trình làm việc với VNPAY. Bản demo hiện tại giữ hoàn tiền trong đồ án ở mức mô phỏng. [API refund Sandbox](https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr%26refund.html) · [Liên hệ VNPAY](https://sandbox.vnpayment.vn/apis/contact/)

Với terminal được cấp URL thanh toán `sandbox.vnpaytest.vn`, đặt `VNPAY_PAY_URL` theo email. Nếu để trống, Payment dùng URL `sandbox.vnpayment.vn` như trước. Hai tên miền đều được checkout chấp nhận. QueryDR dùng endpoint `sandbox.vnpayment.vn` được ghi trong tài liệu, cần kiểm thử bằng merchant của nhóm. [Tài liệu QueryDR](https://sandbox.vnpaytest.vn/apis/docs/truy-van-hoan-tien/querydr%26refund.html)

Nếu đã chia sẻ chuỗi bí mật qua chat, hãy đổi hoặc xin cấp lại trước khi bật Sandbox online. Nhập giá trị mới trực tiếp trong Render Environment hoặc `.env` của môi trường đang thử.

## Cấu hình online trên Render

1. Lấy mã terminal `vnp_TmnCode` và bí mật `vnp_HashSecret` được cấp cho merchant Sandbox.
2. Khai báo IPN công khai qua HTTPS với VNPAY. `Return URL` được gửi đi khi tạo link thanh toán. `IPN URL` được cấu hình ở phía merchant Sandbox.

   | Địa chỉ | Giá trị |
   |---|---|
   | Website | `https://mqtt-linhkien-btl-demo.web.app` |
   | Return URL | `https://mqtt-linhkien-btl-gateway-dr99.onrender.com/api/payments/vnpay/return` |
   | IPN URL | `https://mqtt-linhkien-btl-gateway-dr99.onrender.com/api/payments/vnpay/ipn` |

3. Áp dụng migration `20261216000100_vnpay_sandbox` vào `payment_db` bằng Prisma với kết nối trực tiếp của role `payment_svc`. Với Docker Compose local, entrypoint chạy migration của Payment Service lúc khởi động. [Runbook migration trên Neon](deploy-online.md#chuẩn-bị-database)
4. Phát hành User, Gateway, Order, Payment và frontend có bản tích hợp. Trong Render Dashboard, nhập các biến dưới đây ở **Environment** của **Payment Service**, rồi lưu để Render khởi động lại. Cài `USER_SERVICE_URL` của Order theo Blueprint. Để VNPAY gọi IPN, Gateway dùng cho demo cần truy cập được từ Internet.

   ```dotenv
   PAYMENT_PROVIDER=vnpay-sandbox
   VNPAY_TMN_CODE=<ma-merchant-sandbox>
   VNPAY_PAY_URL=https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html
   VNPAY_HASH_SECRET=<bi-mat-merchant-sandbox>
   VNPAY_RETURN_URL=https://mqtt-linhkien-btl-gateway-dr99.onrender.com/api/payments/vnpay/return
   VNPAY_FRONTEND_URL=https://mqtt-linhkien-btl-demo.web.app
   ```

   Đặt `VNPAY_SERVER_IP` nếu merchant yêu cầu IP của máy chủ khi truy vấn đối soát. Biến này được dùng làm giá trị dự phòng nếu lúc tạo link thiếu IP người dùng và có mặc định phục vụ test local. Lưu bí mật trong Render Environment hoặc file `.env` riêng. [Tài liệu QueryDR](https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr%26refund.html)

5. Đăng nhập, điền họ tên, điện thoại và địa chỉ mẫu trong **Hồ sơ**. Chọn linh kiện còn tồn với tổng tiền VND nguyên, ví dụ **từ 10.000 đồng**. Trong checkout, chọn **Thanh toán trước (thử nghiệm)** rồi dùng thẻ test của VNPAY. Phương thức **Thanh toán khi nhận hàng** gửi đơn tới Admin để duyệt và xử lý giao hàng mô phỏng trong project.

## Cấu hình localhost với Docker Compose

1. Từ thư mục gốc, chạy `docker compose up -d --build` với thiết lập local. Web ở `http://localhost:8081`, Gateway ở `http://127.0.0.1:8080`. Kiểm tra Gateway phản hồi trước khi bật Sandbox.
2. Mở một tunnel HTTPS tới cổng Gateway. Ví dụ, trên máy đã đăng nhập ngrok, chạy `ngrok http 8080`. Giữ tunnel mở trong buổi demo. [Hướng dẫn ngrok](https://ngrok.com/docs/start)
3. Lưu biến môi trường vào `.env` ở thư mục gốc. Dùng origin HTTPS mà tunnel trả về thay cho `<gateway-tunnel>`.

   ```dotenv
   PAYMENT_PROVIDER=vnpay-sandbox
   VNPAY_TMN_CODE=<ma-merchant-sandbox>
   VNPAY_PAY_URL=https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html
   VNPAY_HASH_SECRET=<bi-mat-merchant-sandbox>
   VNPAY_RETURN_URL=https://<gateway-tunnel>/api/payments/vnpay/return
   VNPAY_FRONTEND_URL=http://localhost:8081
   ```

4. Trỏ IPN của merchant thử local tới `https://<gateway-tunnel>/api/payments/vnpay/ipn`, rồi chạy `docker compose up -d --build payment-service` để nạp biến và chạy migration nếu có. Mở web tại `http://localhost:8081` để giữ phiên đăng nhập cùng origin với đường quay về. Dùng mã merchant Sandbox riêng cho local và online nếu cần chạy đồng thời, vì mỗi cấu hình IPN cần trỏ đến đúng Gateway xử lý giao dịch.

Khi chỉ thử chuyển hướng trình duyệt trên cùng máy, backend cũng chấp nhận `VNPAY_RETURN_URL=http://localhost:8080/api/payments/vnpay/return` với frontend localhost. IPN từ VNPAY vẫn cần một endpoint HTTPS công khai.

## Luồng và điểm kiểm tra

- **Khởi tạo.** Order chốt giá, giữ hàng và tạo thanh toán `PENDING`. Payment sinh link ký HMAC-SHA512, dùng mã giao dịch duy nhất và thời hạn 15 phút. Số tiền gửi sang VNPAY lấy từ đơn đã lưu và nhân 100.
- **Cửa sổ thanh toán.** Khi bấm đặt hàng với phương thức trả trước, frontend mở cửa sổ riêng cho VNPAY và trang chính chuyển sang chi tiết đơn để theo dõi. Nếu trình duyệt chặn cửa sổ hoặc người dùng đóng cửa sổ trước khi thanh toán, mở lại qua **Tiếp tục thanh toán Sandbox** khi link còn hạn.
- **Xác nhận.** IPN xác minh chữ ký, merchant, mã giao dịch và số tiền trước khi ghi kết quả. Browser return kiểm tra dữ liệu rồi đưa người dùng về trang đơn hàng. Order chỉ chuyển sang `PAID` sau khi Payment đã xác nhận. Nếu VNPAY xác nhận giao dịch lỗi hoặc bị hủy, Order hoàn lại tồn đã giữ.
- **Thử lại.** Một yêu cầu checkout lặp cho cùng đơn dùng lại bản ghi thanh toán. Khi xác nhận IPN đến lặp, Payment phản hồi giao dịch đã được xác nhận. Nếu IPN chưa đến, Order tiếp tục đọc Payment và Payment có thể truy vấn QueryDR tối đa một lần mỗi phút cho giao dịch còn chờ trong 24 giờ đầu. Việc đọc lại qua QueryDR vẫn cần phản hồi có chữ ký và dữ liệu khớp.
- **Hết hạn.** Khi VNPAY xác nhận mã trạng thái `08`, Order tự hủy đơn và hoàn tồn. Nếu không có IPN, QueryDR có thể xác nhận mã `91` sau khi link hết hạn ít nhất hai phút. Chỉ phản hồi có chữ ký và khớp merchant, mã giao dịch mới dùng để tự hủy. Khi đối soát lỗi hoặc kết quả còn chưa rõ, đơn tiếp tục chờ. Worker Order xử lý khi service đang chạy.
- **Hoàn tiền.** Nút hủy đơn và hoàn tiền trong Admin vẫn cập nhật trạng thái mô phỏng của project. API hoàn tiền Sandbox là một tích hợp riêng, cần kiểm chứng trước khi dùng chức năng hoàn tiền trên cổng VNPAY.

## Kịch bản trình bày và cải tiến

| Kịch bản | Kết quả cần nhìn |
|---|---|
| Thanh toán thành công | Cửa sổ Sandbox quay về đơn. Hai nhãn hiển thị **Thanh toán · Đã thanh toán** và **Giao hàng · Chờ duyệt đơn**. Giỏ được dọn khi xác nhận thành công. |
| Thanh toán khi nhận hàng | Hai nhãn hiển thị **Thanh toán · Chưa thanh toán** và **Giao hàng · Chờ duyệt đơn**. Bước xác nhận đã giao và thu tiền cập nhật cả hai nhãn. |
| Hủy hoặc thanh toán lỗi trên cổng | Khi Sandbox xác nhận giao dịch thất bại, hai nhãn hiển thị **Thanh toán · Thất bại** và **Giao hàng · Tạm dừng**. Hệ thống trả tồn đã giữ và giữ các dòng sản phẩm trong giỏ để đặt lại. |
| Reload trang kết quả | Trang đọc trạng thái đã lưu của cùng đơn. |
| Link hết hạn và cổng xác nhận chưa thanh toán | Đơn chuyển sang **Đã hủy**, tồn được hoàn một lần và giỏ vẫn còn để khách đặt lại. |

Trước buổi demo, chạy một lượt end-to-end với merchant Sandbox của nhóm để kiểm tra IPN và QueryDR. Phần nên làm tiếp là màn đối soát cho các giao dịch treo lâu và kiểm thử API refund Sandbox nếu nhóm cần trình bày luồng đó. Giữ Payment Service ở chế độ Sandbox trong lúc còn giao dịch Sandbox đang chờ.
