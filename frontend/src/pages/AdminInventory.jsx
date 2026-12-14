import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api';
import ListContinuation, { useInfiniteList } from '../components/ListContinuation.jsx';
import { formatDate } from '../utils/format.js';

const REASONS = { ORDER_RESERVED: 'Giữ hàng', ORDER_RELEASED: 'Hoàn kho', INITIAL_STOCK: 'Tồn kho ban đầu' };

export default function AdminInventory() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [threshold, setThreshold] = useState('');
  const [notice, setNotice] = useState('');
  const loadPage = useCallback((page) => api.inventoryHistory(id, page), [id]);
  const list = useInfiniteList(loadPage);
  const { result: history } = list;
  const load = useCallback(async () => {
    const item = await api.adminGetProduct(id);
    setProduct(item);
    setThreshold(String(item.lowStockThreshold));
  }, [id]);

  useEffect(() => { load().catch((err) => setError(err.message)); }, [load]);

  async function adjust(e) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    const amount = Number(form.get('amount'));
    const delta = form.get('type') === 'set' ? amount - product.stock
      : form.get('type') === 'reduce' ? -amount : amount;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.adjustInventory(id, { delta, expectedStock: product.stock, reason: form.get('reason') });
      element.reset();
      await load();
      list.reload();
      setNotice('Đã cập nhật tồn kho.');
    } catch (err) {
      setError(err.message);
      if (err.status === 409) await load().catch(() => {});
    } finally { setBusy(false); }
  }

  async function updateThreshold(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const item = await api.updateLowStockThreshold(id, Number(threshold));
      setProduct(item);
      setNotice('Đã lưu ngưỡng cảnh báo.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <Link to="/admin/inventory">Về danh sách kho</Link>
      <h1>{product?.name ?? 'Kho hàng'}</h1>
      {error && <p className="state error" role="alert">{error}</p>}
      {notice && <p className="state success" role="status">{notice}</p>}
      {product && <form className="panel admin-filters" onSubmit={adjust}>
        <p><b>{product.stock}</b> khả dụng</p>
        <label className="field">Thao tác <select name="type">
          <option value="add">Nhập hàng</option><option value="reduce">Giảm số lượng</option><option value="set">Đặt số lượng thực tế</option>
        </select></label>
        <label className="field">Số lượng <input name="amount" type="number" min="0" max="1000000" required /></label>
        <label className="field">Lý do <input name="reason" required maxLength={300} /></label>
        <button className="btn btn-yellow" disabled={busy}>Cập nhật kho</button>
      </form>}
      {product && <form className="panel admin-filters admin-detail" onSubmit={updateThreshold}>
        <label className="field">Ngưỡng cảnh báo sắp hết hàng
          <input type="number" min="0" max="1000000" value={threshold} onChange={(e) => setThreshold(e.target.value)} required />
        </label>
        <button className="btn btn-light" disabled={busy}>Lưu ngưỡng cảnh báo</button>
      </form>}
      <h2>Lịch sử tồn kho</h2>
      {!!history?.items.length && <div className="table-wrap">
        <table className="admin-table">
          <thead><tr><th>Thời gian</th><th>Trước</th><th>Thay đổi</th><th>Sau</th><th>Lý do</th><th>Người quản trị / Đơn</th></tr></thead>
          <tbody>{history.items.map((row) => <tr key={row.id}>
            <td>{formatDate(row.createdAt)}</td><td>{row.before}</td><td>{row.delta}</td><td>{row.after}</td><td>{REASONS[row.reason] ?? row.reason}</td>
            <td>{row.orderId ? <Link to={`/admin/orders/${row.orderId}`}>{row.orderId.slice(0, 8)}</Link> : row.actorId ?? '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      <ListContinuation {...list} endMessage="Đã xem hết lịch sử kho." emptyMessage="Chưa có thay đổi tồn kho." />
    </>
  );
}
