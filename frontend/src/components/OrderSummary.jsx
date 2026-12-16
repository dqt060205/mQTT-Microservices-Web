import { Link } from 'react-router-dom';
import { formatDate, formatPrice } from '../utils/format.js';
import { ORDER_LABELS, paymentLabel } from '../utils/orders.js';

export default function OrderSummary({ order }) {
  return (
    <>
      <p><b>Trạng thái đơn</b> · {ORDER_LABELS[order.status] ?? order.status}</p>
      <p><b>Phương thức</b> · {order.paymentMethod === 'COD' ? 'Thanh toán khi nhận hàng' : 'Thanh toán trước'}</p>
      <p><b>Thanh toán mô phỏng</b> · {paymentLabel(order)}</p>
      {(order.shippingPhone || order.shippingAddress) && (
        <p><b>Thông tin nhận hàng</b> · {[order.shippingName, order.shippingPhone, order.shippingAddress].filter(Boolean).join(' · ')}</p>
      )}
      <p><b>Giao hàng mô phỏng</b> · {ORDER_LABELS[order.shippingStatus] ?? 'Chưa giao'}</p>
      {order.processing && <p>Đang xử lý. Bạn có thể tải lại để xem kết quả mới.</p>}
      <ul>{order.items?.map((item) => (
        <li key={item.id}><Link to={`/products/${item.productId}`}>{item.productName}</Link> ×{item.quantity} · {formatPrice(item.unitPrice)}</li>
      ))}</ul>
      <p><b>Tổng tiền mô phỏng</b> · {formatPrice(order.totalAmount)}</p>
      {order.rejectionReason && <p><b>{order.status === 'CANCELLED' ? 'Lý do hủy' : 'Lý do từ chối'}</b> · {order.rejectionReason}</p>}
      <h3>Lịch sử trạng thái</h3>
      {order.history?.length ? <ol className="order-timeline">{order.history.map((entry) => (
        <li key={entry.id}>{formatDate(entry.createdAt)} · {ORDER_LABELS[entry.status] ?? entry.status}{entry.reason && ` · ${entry.reason}`}</li>
      ))}</ol> : <p>Chưa có lịch sử cập nhật cho đơn này.</p>}
    </>
  );
}
