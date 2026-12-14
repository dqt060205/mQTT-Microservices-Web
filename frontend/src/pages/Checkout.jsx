import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import ProductImage from '../components/ProductImage.jsx';
import { useCart } from '../context/CartContext.jsx';
import { formatPrice } from '../utils/format.js';

export default function Checkout() {
  const { items, count, subtotal, refresh, cartError } = useCart();
  const navigate = useNavigate();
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

  const placeOrder = async (e) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setError('');
    try {
      const saved = JSON.parse(sessionStorage.getItem('mqtt_checkout') ?? 'null');
      const key = saved?.cartVersion === cartVersion ? saved.key : crypto.randomUUID();
      sessionStorage.setItem('mqtt_checkout', JSON.stringify({ cartVersion, key }));
      const order = await api.createOrder({}, key);
      if (order.status === 'PAYMENT_FAILED' || order.status === 'REJECTED' || order.status === 'CANCELLED') {
        sessionStorage.removeItem('mqtt_checkout');
      }
      await refresh();
      navigate('/orders', { state: { placed: order }, replace: true });
    } catch (err) {
      if (err.status === 400 || err.status === 409) sessionStorage.removeItem('mqtt_checkout');
      setError(err.message);
      setSubmitting(false);
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <form className="cart-layout" onSubmit={placeOrder}>
      <section className="panel">
        <h1>Đặt hàng</h1>

        <h2>Thanh toán và giao hàng mô phỏng</h2>
        <p>Số tiền và trạng thái giao hàng chỉ dùng để minh họa quy trình đặt hàng.</p>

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
