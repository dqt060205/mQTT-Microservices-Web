import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { isMock } from '../api';
import '../admin.css';

const sections = [
  ['', 'Tổng quan'], ['products', 'Sản phẩm'], ['categories', 'Danh mục'],
  ['inventory', 'Kho hàng'], ['orders', 'Đơn hàng'], ['reviews', 'Đánh giá'],
];

export default function AdminLayout() {
  const { pathname } = useLocation();
  if (isMock && pathname !== '/admin' && !pathname.startsWith('/admin/products')) {
    return <p className="state">Trang này cần kết nối API của cửa hàng.</p>;
  }
  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <h2>Quản lý cửa hàng</h2>
        <nav aria-label="Quản trị">
          {sections.filter(([path]) => !isMock || path === 'products').map(([path, label]) => (
            <NavLink key={path} end={!path} to={path ? `/admin/${path}` : '/admin'}>{label}</NavLink>
          ))}
        </nav>
      </aside>
      <div className="admin-main"><Outlet /></div>
    </div>
  );
}
