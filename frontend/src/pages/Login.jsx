import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { isMock } from '../api';

export default function Login() {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from || '/';
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'signin') await signIn(form.email, form.password);
      else await signUp(form);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const creating = mode === 'signup';

  return (
    <div className="auth">
      <Link to="/" className="logo logo-dark">mQTT<span>.iot</span></Link>
      <form className="panel" onSubmit={submit}>
        <h1>{creating ? 'Đăng ký' : 'Đăng nhập'}</h1>
        {error && <p className="state error">{error}</p>}
        {creating && (
          <label className="field">Họ và tên
            <input value={form.name} onChange={set('name')} required autoComplete="name" />
          </label>
        )}
        <label className="field">Email
          <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
        </label>
        <label className="field">Mật khẩu
          <input type="password" value={form.password} onChange={set('password')} required minLength={creating ? 8 : 1} autoComplete={creating ? 'new-password' : 'current-password'} />
          {creating && <small>Tối thiểu 8 ký tự</small>}
        </label>
        <button className="btn btn-yellow btn-block" disabled={busy}>{busy ? 'Đang xử lý…' : creating ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
        {isMock && !creating && <p className="hint">Tài khoản mô phỏng: demo@mqtt.dev / demo1234</p>}
      </form>
      <button className="btn btn-light auth-switch" onClick={() => { setMode(creating ? 'signin' : 'signup'); setError(''); }}>
        {creating ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}
      </button>
    </div>
  );
}
