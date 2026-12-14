import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { categoryLabel } from '../utils/format.js';
import api, { isMock } from '../api';

export default function Header() {
  const { user, signOut } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const activeCat = location.pathname === '/' ? params.get('category') || '' : '';
  const [q, setQ] = useState(params.get('q') || '');
  const [category, setCategory] = useState(params.get('category') || '');
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    setQ(params.get('q') || '');
    setCategory(params.get('category') || '');
  }, [params]);

  useEffect(() => {
    let active = true;
    api.listCategories().then((rows) => {
      if (active) setCategories(rows.map(({ name, slug }) => ({ name, slug: isMock ? name : slug })));
    }).catch(() => {});
    return () => { active = false; };
  }, [location.pathname]);

  const matchesCategory = (item, value) => item.slug?.toLowerCase() === value.toLowerCase()
    || item.name.toLowerCase() === value.toLowerCase();
  const selectedCategory = categories.find((item) => matchesCategory(item, category))?.slug ?? '';

  const search = (e) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (q.trim()) next.set('q', q.trim());
    if (category) next.set('category', category);
    navigate(`/?${next}`);
  };

  return (
    <header>
      <div className="topbar">
        <Link to="/" className="logo" aria-label="Trang chủ mQTT">mQTT<span>.iot</span></Link>

        <form className="search" onSubmit={search} role="search">
          <select value={selectedCategory} onChange={(e) => setCategory(e.target.value)} aria-label="Danh mục">
            <option value="">Tất cả</option>
            {categories.map(({ name, slug }) => <option key={slug} value={slug}>{categoryLabel(name)}</option>)}
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={160} placeholder="Tìm bo mạch, cảm biến, tụ điện…" aria-label="Tìm sản phẩm" />
          <button type="submit" aria-label="Tìm">🔍</button>
        </form>

        {user ? (
          <div className="navitem">
            <small>Chào {user.name?.split(' ')[0] || 'bạn'}</small>
            <button className="linkbtn" onClick={() => { signOut(); navigate('/'); }}>Đăng xuất</button>
          </div>
        ) : (
          <Link to="/login" className="navitem"><b>Đăng nhập</b></Link>
        )}
        {user?.role === 'admin' && (
          <Link to="/admin" className="navitem"><b>Quản trị</b></Link>
        )}
        <Link to="/orders" className="navitem"><b>Đơn hàng</b></Link>
        <Link to="/cart" className="cartlink" aria-label={`Giỏ hàng, ${count} sản phẩm`}>
          🛒 <b>Giỏ hàng</b> <span className="cartcount">{count}</span>
        </Link>
      </div>

      <div className="subnav-bar">
        <nav className="subnav" aria-label="Duyệt cửa hàng">
          <Link to="/" className={location.pathname === '/' && !activeCat ? 'active' : ''}>Tất cả sản phẩm</Link>
          {categories.map((item) => (
            <Link key={item.slug} to={`/?category=${encodeURIComponent(item.slug)}`}
              className={activeCat && matchesCategory(item, activeCat) ? 'active' : ''}>{categoryLabel(item.name)}</Link>
          ))}
          <Link to="/tutorials" className={location.pathname.startsWith('/tutorials') ? 'active' : ''}><b>Hướng dẫn</b></Link>
          {isMock && <span className="mockflag">Dữ liệu mô phỏng</span>}
        </nav>
      </div>
    </header>
  );
}
