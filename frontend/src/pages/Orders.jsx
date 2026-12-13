import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api';
import ProductImage from '../components/ProductImage.jsx';
import { formatDate, formatPrice } from '../utils/format.js';

const CANCELLABLE = ['PENDING', 'PAYMENT_FAILED', 'PAID'];
const LABEL = {
  PENDING: 'Chờ xử lý',
  PAID: 'Đã thanh toán',
  PAYMENT_FAILED: 'Thanh toán lỗi',
  CANCELLED: 'Đã hủy',
  SHIPPED: 'Đang giao',
  DELIVERED: 'Đã giao',
};

const TABS = [
  ['ALL', 'Tất cả'],
  ['PAID', 'Đã thanh toán'],
  ['PENDING', 'Chờ xử lý'],
  ['SHIPPED', 'Đang giao'],
  ['CANCELLED', 'Đã hủy'],
];

export default function Orders() {
  const { state } = useLocation();
  const placed = state?.placed;
  const [orders, setOrders] = useState(null);
  const [filter, setFilter] = useState('ALL');
  const [error, setError] = useState('');

  useEffect(() => {
    api.listOrders().then(setOrders).catch((e) => setError(e.message));
  }, []);

  const cancel = async (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn hủy đơn hàng này?')) return;
    setError('');
    try {
      const updated = await api.cancelOrder(id);
      setOrders((list) => list.map((o) => (o.id === id ? { ...o, ...updated } : o)));
    } catch (e) { setError(e.message); }
  };

  const visibleOrders = orders?.filter((o) => (filter === 'ALL' ? true : o.status === filter));

  return (
    <div className="orders">
      <h1>Lịch sử đơn hàng</h1>

      {placed?.status === 'PAID' && (
        <p className="state success">
          🎉 Đặt hàng thành công! Đơn hàng #{placed.id.slice(0, 8)} đã được thanh toán.
        </p>
      )}
      {placed && placed.status !== 'PAID' && (
        <p className="state error">
          Đơn hàng đã được ghi nhận nhưng giao dịch thanh toán không thành công. Bạn có thể hủy đơn bên dưới và thử lại.
        </p>
      )}
      {error && <p className="state error">{error}</p>}
      {!orders && !error && <p className="state">Đang tải danh sách đơn hàng…</p>}

      {orders && orders.length > 0 && (
        <div className="order-tabs" role="tablist" aria-label="Lọc theo trạng thái">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`chip${filter === key ? ' on' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {orders?.length === 0 && (
        <div className="panel center">
          <div className="empty-icon">📋</div>
          <h2>Bạn chưa có đơn hàng nào</h2>
          <p>Các đơn hàng sau khi thanh toán sẽ xuất hiện tại đây để bạn theo dõi.</p>
          <Link to="/" className="btn btn-yellow">Bắt đầu mua sắm</Link>
        </div>
      )}

      {orders && orders.length > 0 && visibleOrders.length === 0 && (
        <p className="state">Không có đơn hàng nào ở trạng thái này.</p>
      )}

      {visibleOrders?.map((o) => (
        <section key={o.id} className="order">
          <div className="order-head">
            <div><small>Ngày đặt</small><b>{formatDate(o.createdAt)}</b></div>
            <div><small>Tổng tiền</small><b className="price" style={{ fontSize: 15 }}>{formatPrice(o.totalAmount)}</b></div>
            <div><small>Người nhận</small><b>{o.shippingName}</b></div>
            <div className="order-id">
              <small>Mã đơn #{o.id.slice(0, 8)}</small>
              <span className={`badge badge-${o.status}`}>{LABEL[o.status] || o.status}</span>
            </div>
          </div>
          <div className="order-body">
            {o.items.map((i) => (
              <div key={i.id} className="cart-row">
                <ProductImage product={{ name: i.productName, imageUrl: i.imageUrl }} size="sm" />
                <div className="cart-info">
                  <Link to={`/products/${i.productId}`}><h3>{i.productName}</h3></Link>
                  <p>Số lượng: {i.quantity} · Đơn giá: {formatPrice(i.unitPrice)}</p>
                </div>
                <p className="price" style={{ fontSize: 15 }}>{formatPrice(i.unitPrice * i.quantity)}</p>
              </div>
            ))}
            <div className="order-foot">
              <small className="hint" style={{ margin: 0 }}>
                {o.shippingAddress ? `📍 Giao tới: ${o.shippingAddress}` : ''}
                {o.shippingPhone ? ` (${o.shippingPhone})` : ''}
              </small>
              {CANCELLABLE.includes(o.status) && (
                <button className="btn btn-light" onClick={() => cancel(o.id)}>Hủy đơn hàng</button>
              )}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
