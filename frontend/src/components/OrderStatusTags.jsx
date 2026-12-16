import { paymentLabel, shippingLabel } from '../utils/orders.js';

export default function OrderStatusTags({ order }) {
  const shippingState = order.shippingStatus && order.shippingStatus !== 'NOT_SHIPPED' ? order.shippingStatus : order.status;
  return (
    <div className="order-status-tags">
      <span className={`badge badge-${order.paymentStatus}`}>Thanh toán · {paymentLabel(order)}</span>
      <span className={`badge badge-${shippingState}`}>Giao hàng · {shippingLabel(order)}</span>
    </div>
  );
}
