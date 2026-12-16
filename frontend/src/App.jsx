import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Header from './components/Header.jsx';
import Home from './pages/Home.jsx';
import ProductDetail from './pages/ProductDetail.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import Profile from './pages/Profile.jsx';
import Orders from './pages/Orders.jsx';
import Login from './pages/Login.jsx';
import Tutorials from './pages/Tutorials.jsx';
import TutorialDetail from './pages/TutorialDetail.jsx';
import AdminProducts from './pages/AdminProducts.jsx';
import AdminProductForm from './components/AdminProductForm.jsx';
import AdminLayout from './pages/AdminLayout.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import AdminCategories from './pages/AdminCategories.jsx';
import AdminInventory from './pages/AdminInventory.jsx';
import AdminOrders from './pages/AdminOrders.jsx';
import AdminReviews from './pages/AdminReviews.jsx';
import { useAuth } from './context/AuthContext.jsx';

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="state">Đang tải…</p>;
  return user ? children : <Navigate to="/login" state={{ from: location.pathname }} replace />;
}

function RequireAdmin({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="state">Đang tải…</p>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return user.role === 'admin' ? children : <p className="state">Bạn cần quyền quản trị để mở trang này.</p>;
}

export default function App() {
  return (
    <>
      <Header />
      <main className="page">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route path="/tutorials" element={<Tutorials />} />
          <Route path="/tutorials/:slug" element={<TutorialDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/login" element={<Login />} />
          <Route path="/checkout" element={<RequireAuth><Checkout /></RequireAuth>} />
          <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/orders" element={<RequireAuth><Orders /></RequireAuth>} />
          <Route path="/orders/:id" element={<RequireAuth><Orders /></RequireAuth>} />
          <Route path="/admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
            <Route index element={<AdminDashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="products/new" element={<AdminProductForm />} />
            <Route path="products/:id/edit" element={<AdminProductForm />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="inventory" element={<AdminProducts key="inventory" inventory />} />
            <Route path="inventory/:id" element={<AdminInventory />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="orders/:id" element={<AdminOrders />} />
            <Route path="reviews" element={<AdminReviews />} />
          </Route>
          <Route path="*" element={<p className="state">Không tìm thấy trang.</p>} />
        </Routes>
      </main>
      <footer className="footer">
        <div className="footer-inner">
          <span><b>mQTT.iot</b> — Bo mạch IoT, cảm biến và hướng dẫn thực hành</span>
          <nav className="footer-nav">
            <Link to="/">Sản phẩm</Link>
            <Link to="/tutorials">Hướng dẫn</Link>
            <Link to="/orders">Đơn hàng</Link>
            <Link to="/cart">Giỏ hàng</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
