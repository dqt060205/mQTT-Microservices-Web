import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ProductImage from '../components/ProductImage.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { formatPrice } from '../utils/format.js';

export default function Cart() {
  const { user } = useAuth();
  const { items, count, subtotal, update, remove, cartError, refresh } = useCart();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  const run = async (fn) => {
    setError('');
    try { await fn(); } catch (e) { setError(e.message); await refresh(); }
  };

  if (!user) {
    return (
      <div className="panel center">
        <h1>Giỏ hàng của bạn</h1>
        <p>Đăng nhập để xem sản phẩm đã thêm.</p>
        <Link to="/login" state={{ from: '/cart' }} className="btn btn-yellow">Đăng nhập</Link>
      </div>
    );
  }

  if (cartError) return <div className="panel"><p role="alert">{cartError}</p><button type="button" className="btn btn-light" onClick={refresh}>Tải lại giỏ hàng</button></div>;

  if (items.length === 0) {
    return (
      <div className="panel center">
        <h1>Giỏ hàng đang trống</h1>
        <p>Tìm linh kiện cho dự án của bạn.</p>
        <Link to="/" className="btn btn-yellow">Tiếp tục mua sắm</Link>
      </div>
    );
  }

  return (
    <div className="cart-layout">
      <section className="panel">
        <h1>Giỏ hàng</h1>
        {error && <p className="state error">{error}</p>}
        {items.map(({ id, quantity, product }) => (
          <div key={id} className="cart-row">
            <Link to={`/products/${product.id}`}><ProductImage product={product} size="sm" /></Link>
            <div className="cart-info">
              {product.available === false ? <h3>Sản phẩm đã ngừng kinh doanh</h3> : (
                <Link to={`/products/${product.id}`}><h3>{product.name}</h3></Link>
              )}
              {product.stock > 0 ? <p className="instock">Còn {product.stock} sản phẩm</p> : <p className="out">Hết hàng</p>}
              <div className="cart-actions">
                <label>Số lượng
                  <select value={quantity} disabled={product.stock === 0} onChange={(e) => run(() => update(id, Number(e.target.value)))}>
                    {quantity > (product.stock ?? 10) && <option value={quantity} disabled>{quantity} · vượt tồn kho</option>}
                    {Array.from({ length: Math.min(product.stock ?? Math.max(10, quantity), 999) }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}
                  </select>
                </label>
                <button className="linkbtn" onClick={() => run(() => remove(id))}>Xóa</button>
              </div>
            </div>
            <p className="price">{product.available === false ? '—' : formatPrice(product.price * quantity)}</p>
          </div>
        ))}
        <p className="subtotal-line">Tạm tính ({count} sản phẩm): <b>{formatPrice(subtotal)}</b></p>
      </section>

      <aside className="panel buybox">
        <p>Tạm tính ({count} sản phẩm): <b className="price">{formatPrice(subtotal)}</b></p>
        <button className="btn btn-yellow btn-block" disabled={items.some(({ product, quantity }) => product.stock < quantity)} onClick={() => navigate('/checkout')}>Tiến hành đặt hàng</button>
      </aside>
    </div>
  );
}
