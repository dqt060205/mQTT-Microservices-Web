import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import ProductImage from '../components/ProductImage.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatPrice } from '../utils/format.js';
import { openSandboxWindow, sandboxCheckoutUrl } from '../utils/orders.js';
import { hasShippingProfile } from '../utils/profile.js';

export default function Checkout() {
  const { items, count, subtotal, refresh, cartError } = useCart();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [paymentMethod, setPaymentMethod] = useState('ONLINE');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const cartVersion = JSON.stringify(items.map(({ id, quantity, updatedAt }) => [id, quantity, updatedAt]));

  if (cartError) return <p className="state error" role="alert">{cartError} <Link to="/cart">Về giỏ hàng</Link></p>;

  if (items.length === 0) {
    return (
      <div className="panel center">
        <h1>Giỏ hàng chưa có sản phẩm</h1>
        <Link to="/" className="btn btn-yellow">Tiếp tục mua sắm</Link>
      </div>
    );
  }

  if (!hasShippingProfile(user)) {
    return (
      <section className="panel">
        <h1>Hoàn thiện hồ sơ trước khi đặt hàng</h1>
        <p>Hãy lưu họ tên, số điện thoại và địa chỉ nhận hàng.</p>
        <Link className="btn btn-yellow" to="/profile" state={{ from: '/checkout' }}>Cập nhật hồ sơ</Link>
      </section>
    );
  }

  const placeOrder = async (e) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setError('');
    let paymentWindow;
    try {
      const saved = JSON.parse(sessionStorage.getItem('mqtt_checkout') ?? 'null');
      const previous = saved?.cartVersion === cartVersion && (!saved.userId || saved.userId === user.id) ? saved : null;
      if (previous && (previous.paymentMethod ?? 'ONLINE') !== paymentMethod) {
        if (previous.orderId) navigate(`/orders/${previous.orderId}`, { replace: true });
        else setError('Hãy thử lại phương thức đã chọn trước đó để hệ thống kiểm tra đơn đang xử lý.');
        setSubmitting(false);
        return;
      }
      const key = previous?.key ?? crypto.randomUUID();
      const checkout = { cartVersion, key, userId: user.id, paymentMethod };
      sessionStorage.setItem('mqtt_checkout', JSON.stringify(checkout));
      // Open during the submit gesture so the browser can allow the popup before the API responds.
      if (paymentMethod === 'ONLINE' && api.getPayment) paymentWindow = openSandboxWindow();
      const order = await api.createOrder({ paymentMethod }, key);
      sessionStorage.setItem('mqtt_checkout', JSON.stringify({ ...checkout, orderId: order.id }));
      const sandboxUrl = order.status === 'PENDING' && sandboxCheckoutUrl(order.paymentUrl);
      if (sandboxUrl) {
        const popupOpened = Boolean(paymentWindow && !paymentWindow.closed);
        if (popupOpened) {
          paymentWindow.location.replace(sandboxUrl);
          paymentWindow = null;
        }
        navigate(`/orders/${order.id}`, { replace: true, state: { popupBlocked: !popupOpened } });
        return;
      }
      if (order.status !== 'PENDING' && !order.processing) {
        sessionStorage.removeItem('mqtt_checkout');
      }
      await refresh();
      if (api.getOrder && (['PENDING', 'PAYMENT_FAILED'].includes(order.status) || order.processing)) {
        navigate(`/orders/${order.id}`, { replace: true });
      } else {
        navigate('/orders', { state: { placed: order }, replace: true });
      }
    } catch (err) {
      if (err.status === 400 || err.status === 409) sessionStorage.removeItem('mqtt_checkout');
      setError(err.message);
      setSubmitting(false);
    } finally {
      paymentWindow?.close();
      inFlight.current = false;
    }
  };

  return (
    <form className="cart-layout" onSubmit={placeOrder}>
      <section className="panel">
        <h1>Đặt hàng</h1>

        <h2>Thông tin nhận hàng mô phỏng</h2>
        <p>{user.name} · {user.phone}</p>
        <p>{user.shippingAddress}</p>
        <Link to="/profile" state={{ from: '/checkout' }}>Sửa thông tin nhận hàng</Link>

        <label className="field">Phương thức thanh toán
          <select value={paymentMethod} disabled={submitting} onChange={(event) => setPaymentMethod(event.target.value)}>
            <option value="ONLINE">Thanh toán trước (thử nghiệm)</option>
            <option value="COD">Thanh toán khi nhận hàng (COD mô phỏng)</option>
          </select>
        </label>
        {paymentMethod === 'COD'
          ? <p>Đơn sẽ được gửi cho quản trị viên duyệt trước khi giao hàng mô phỏng.</p>
          : <p>Khi cổng VNPAY Sandbox mở, hãy dùng thẻ thử nghiệm.</p>}

        <h2>Sản phẩm trong đơn</h2>
        {items.map(({ id, quantity, product }) => (
          <div key={id} className="cart-row">
            <ProductImage product={product} size="sm" />
            <div className="cart-info"><h3>{product.name}</h3><p>Số lượng: {quantity}</p></div>
            <p className="price">{formatPrice(product.price * quantity)}</p>
          </div>
        ))}
      </section>

      <aside className="panel buybox">
        <button className="btn btn-yellow btn-block" disabled={submitting || items.some(({ product, quantity }) => product.stock < quantity)}>
          {submitting ? 'Đang đặt hàng…' : 'Đặt hàng'}
        </button>
        {error && <p className="state error">{error}</p>}
        <h3>Tóm tắt đơn hàng</h3>
        <p className="sum-row"><span>Sản phẩm ({count}):</span><span>{formatPrice(subtotal)}</span></p>
        <p className="sum-row total"><span>Tổng tiền:</span><span>{formatPrice(subtotal)}</span></p>
      </aside>
    </form>
  );
}
