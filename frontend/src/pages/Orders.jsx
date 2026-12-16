import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import api from '../api';
import ProductImage from '../components/ProductImage.jsx';
import OrderSummary from '../components/OrderSummary.jsx';
import OrderStatusTags from '../components/OrderStatusTags.jsx';
import ListContinuation, { useInfiniteList } from '../components/ListContinuation.jsx';
import { formatDate, formatPrice } from '../utils/format.js';
import { ORDER_LABELS as LABEL, openSandboxWindow, sandboxCheckoutUrl } from '../utils/orders.js';
import { useCart } from '../context/CartContext.jsx';

const CANCELLABLE = ['PENDING', 'AWAITING_APPROVAL', 'PAYMENT_FAILED', 'PAID', 'APPROVED', 'PROCESSING'];

const TABS = [
  ['ALL', 'Tất cả'],
  ...Object.entries(LABEL),
];

function OrderList() {
  const { state } = useLocation();
  const placed = state?.placed;
  const [filter, setFilter] = useState('ALL');
  const [error, setError] = useState('');
  const loadPage = useCallback(async (page) => {
    if (api.listOrderPage) return api.listOrderPage({ page, status: filter === 'ALL' ? undefined : filter });
    const rows = await api.listOrders();
    const items = filter === 'ALL' ? rows : rows.filter((row) => row.status === filter);
    return { items, pagination: { page: 1, totalPages: 1 } };
  }, [filter]);
  const list = useInfiniteList(loadPage);
  const orders = list.result?.items;

  const cancel = async (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn hủy đơn hàng này?')) return;
    setError('');
    try {
      await api.cancelOrder(id);
      list.reload();
    } catch (e) { setError(e.message); }
  };

  return (
    <div className="orders">
      <h1>Lịch sử đơn hàng</h1>

      {placed && (
        <p className="state" role="status">Đã tiếp nhận đơn mô phỏng #{placed.id.slice(0, 8)}.</p>
      )}
      {error && <p className="state error">{error}</p>}

      <div className="order-tabs" role="group" aria-label="Lọc theo trạng thái">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`chip${filter === key ? ' on' : ''}`}
            aria-pressed={filter === key}
            onClick={() => { setError(''); setFilter(key); }}
          >
            {label}
          </button>
        ))}
      </div>

      {orders?.length === 0 && filter === 'ALL' && (
        <div className="panel center">
          <div className="empty-icon">📋</div>
          <h2>Bạn chưa có đơn hàng nào</h2>
          <p>Đơn hàng đã đặt sẽ xuất hiện tại đây để bạn theo dõi.</p>
          <Link to="/" className="btn btn-yellow">Bắt đầu mua sắm</Link>
        </div>
      )}

      {orders?.map((o) => (
        <section key={o.id} className="order">
          <div className="order-head">
            <div><small>Ngày đặt</small><b>{formatDate(o.createdAt)}</b></div>
            <div><small>Tổng tiền</small><b className="price" style={{ fontSize: 15 }}>{formatPrice(o.totalAmount)}</b></div>
            <div><small>Người nhận</small><b>{o.shippingName}</b></div>
            <div className="order-id">
              <small>{api.getOrder ? <Link to={`/orders/${o.id}`}>Mã đơn #{o.id.slice(0, 8)}</Link> : `Mã đơn #${o.id.slice(0, 8)}`}</small>
              <OrderStatusTags order={o} />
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
              {o.rejectionReason && <small>{o.status === 'CANCELLED' ? 'Lý do hủy' : 'Lý do từ chối'} · {o.rejectionReason}</small>}
              {!o.processing && CANCELLABLE.includes(o.status) && (
                <button className="btn btn-light" onClick={() => cancel(o.id)}>Hủy đơn hàng</button>
              )}
            </div>
          </div>
        </section>
      ))}
      <ListContinuation {...list} endMessage="Đã xem hết đơn hàng."
        emptyMessage={filter !== 'ALL' ? 'Không có đơn hàng ở trạng thái này.' : undefined} />
    </div>
  );
}

function OrderDetail({ id }) {
  const { state } = useLocation();
  const [order, setOrder] = useState(null);
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { refresh } = useCart();
  useEffect(() => {
    let active = true;
    api.getOrder(id).then((value) => active && setOrder(value)).catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [id]);

  const paymentPending = order?.status === 'PENDING';
  const pendingPaymentId = paymentPending ? order.paymentId : null;
  useEffect(() => {
    if (!paymentPending) return;
    let active = true;
    let timer;
    let attempts = 0;
    let checking = false;
    if (pendingPaymentId && api.getPayment) {
      api.getPayment(pendingPaymentId).then((value) => {
        if (active) setPayment(value);
      }).catch(() => {});
    }
    const check = async () => {
      if (!active || checking) return;
      clearTimeout(timer);
      checking = true;
      attempts++;
      try {
        const value = await api.getOrder(id);
        if (!active) return;
        setOrder(value);
        if (value.status !== 'PENDING') return;
      } catch {
        // Continue checking after a temporary network error.
      } finally {
        checking = false;
      }
      if (active && attempts < 90) timer = setTimeout(check, attempts < 10 ? 4000 : 10000);
    };
    timer = setTimeout(check, 4000);
    window.addEventListener('focus', check);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('focus', check);
    };
  }, [id, paymentPending, pendingPaymentId]);

  useEffect(() => {
    if (!order?.status || order.status === 'PENDING' || order.processing) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem('mqtt_checkout') ?? 'null');
      if (saved?.orderId === id) sessionStorage.removeItem('mqtt_checkout');
    } catch {
      // The order remains readable if the browser disables session storage.
    }
    if (['PAID', 'AWAITING_APPROVAL'].includes(order.status) || order.paymentStatus === 'FAILED') refresh();
  }, [id, order?.status, order?.processing, order?.paymentStatus, refresh]);

  const checkoutUrl = pendingPaymentId && payment?.id === pendingPaymentId &&
    payment.status === 'PENDING' && new Date(payment.expiresAt) > new Date()
    ? sandboxCheckoutUrl(payment.paymentUrl) : null;

  async function act(action) {
    setBusy(true);
    setError('');
    try {
      const updated = await action(id);
      setOrder(updated);
      if (updated.status === 'PENDING' && updated.paymentId && api.getPayment) {
        setPayment(await api.getPayment(updated.paymentId));
      }
    }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <Link to="/orders">Về đơn hàng của tôi</Link>
      <h1>Đơn hàng mô phỏng #{id.slice(0, 8)}</h1>
      {error && <p className="state error" role="alert">{error}</p>}
      {order && <section className="panel">
        <OrderSummary order={order} />
        {checkoutUrl && <>
          {state?.popupBlocked && <p className="hint">Cửa sổ thanh toán chưa mở. Bấm nút bên dưới để tiếp tục.</p>}
          <a className="btn btn-yellow" href={checkoutUrl} target="_blank" rel="noopener noreferrer" onClick={(event) => {
            const popup = openSandboxWindow();
            if (popup) {
              event.preventDefault();
              popup.location.replace(checkoutUrl);
            }
          }}>Tiếp tục thanh toán Sandbox</a>
        </>}
        {pendingPaymentId && payment?.provider === 'vnpay-sandbox' && payment.status === 'PENDING' && !checkoutUrl &&
          <p className="hint">Link thanh toán đã hết hạn. Hệ thống đang chờ xác nhận từ VNPAY.</p>}
        {!order.processing && order.paymentStatus === 'FAILED' && (
          <Link className="btn btn-yellow" to="/cart">Về giỏ hàng để đặt lại</Link>
        )}
        {order.processing && <button type="button" disabled={busy} className="btn btn-light" onClick={() => act(api.getOrder)}>Tải lại</button>}
        {!order.processing && CANCELLABLE.includes(order.status) && (
          <button type="button" disabled={busy} className="btn btn-light"
            onClick={() => window.confirm('Hủy đơn hàng này?') && act(api.cancelOrder)}>Hủy đơn</button>
        )}
      </section>}
    </>
  );
}

export default function Orders() {
  const { id } = useParams();
  return id && api.getOrder ? <OrderDetail id={id} key={id} /> : <OrderList />;
}
