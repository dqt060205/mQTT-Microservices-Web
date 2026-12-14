import { useEffect, useState } from 'react';
import api from '../api';
import { categoryLabel } from '../utils/format.js';

const EMPTY = { name: '', description: '' };

export default function AdminCategories() {
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api.listCategories().then(setRows);

  useEffect(() => { load().catch((err) => setError(err.message)); }, []);

  async function perform(action) {
    setBusy(true);
    setError('');
    try {
      await action();
      setEditing(null);
      setForm(EMPTY);
      await load();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <h1>Quản lý danh mục</h1>
      {error && <p className="state error" role="alert">{error}</p>}
      <form className="panel admin-form" onSubmit={(e) => {
        e.preventDefault();
        perform(() => api.saveCategory(editing, form));
      }}>
        <label className="field">Tên <input value={form.name} required maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="field">Mô tả <textarea value={form.description} maxLength={2000} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <div className="admin-actions">
          <button className="btn btn-yellow" disabled={busy}>{editing ? 'Lưu danh mục' : 'Thêm danh mục'}</button>
          {editing && <button type="button" className="btn btn-light" onClick={() => { setEditing(null); setForm(EMPTY); }}>Bỏ chỉnh sửa</button>}
        </div>
      </form>
      <div className="table-wrap admin-detail">
        <table className="admin-table">
          <thead><tr><th>Tên</th><th>Mô tả</th><th>Sản phẩm</th><th>Thao tác</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}>
            <td>{categoryLabel(row.name)}</td><td>{row.description}</td><td>{row.productCount}</td>
            <td className="row-actions">
              <button className="linkbtn" type="button" onClick={() => { setEditing(row.id); setForm({ name: row.name, description: row.description ?? '' }); }}>Sửa</button>
              <button className="linkbtn danger" type="button" disabled={busy || row.productCount > 0}
                onClick={() => window.confirm(`Xóa danh mục "${row.name}"?`) && perform(() => api.deleteCategory(row.id))}>Xóa</button>
            </td>
          </tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
