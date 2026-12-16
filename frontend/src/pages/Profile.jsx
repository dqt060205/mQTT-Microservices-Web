import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Profile() {
  const { user, updateProfile } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const fromCheckout = state?.from === '/checkout';

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      await updateProfile({
        fullName: form.get('fullName').trim(),
        phone: form.get('phone').trim(),
        shippingAddress: form.get('shippingAddress').trim(),
      });
      if (fromCheckout) navigate('/checkout', { replace: true });
      else setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h1>Hồ sơ của tôi</h1>
      <p>{user.email}</p>
      <p>Dùng thông tin mẫu cho đơn hàng mô phỏng.</p>
      <form onSubmit={submit} onChange={() => setSaved(false)}>
        <label className="field">Họ và tên
          <input name="fullName" autoComplete="name" defaultValue={user.name} required maxLength={120} />
        </label>
        <label className="field">Số điện thoại
          <input name="phone" type="tel" autoComplete="tel" defaultValue={user.phone ?? ''} required maxLength={30} />
        </label>
        <label className="field">Địa chỉ nhận hàng
          <input name="shippingAddress" autoComplete="street-address" defaultValue={user.shippingAddress ?? ''} required minLength={5} maxLength={255} />
        </label>
        {error && <p className="state error" role="alert">{error}</p>}
        {saved && <p className="state success" role="status">Đã lưu hồ sơ.</p>}
        <button className="btn btn-yellow" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu hồ sơ'}</button>
        {fromCheckout && <> <Link to="/checkout">Quay lại đặt hàng</Link></>}
      </form>
    </section>
  );
}
