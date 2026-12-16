import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api';
import OrderSummary from '../components/OrderSummary.jsx';
import ListContinuation, { useInfiniteList } from '../components/ListContinuation.jsx';
import { formatDate, formatPrice } from '../utils/format.js';
import { ORDER_LABELS, paymentLabel } from '../utils/orders.js';

const NEXT = {
  PAID: ['APPROVED'], AWAITING_APPROVAL: ['APPROVED'], APPROVED: ['PROCESSING', 'SHIPPED'], PROCESSING: ['SHIPPED'], SHIPPED: ['DELIVERED'],
};

const dateAt = (value, nextDay = false) => {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00+07:00`);
  if (nextDay) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
};

function OrderAdminList() {
  const [filters, setFilters] = useState({});
  const loadPage = useCallback((page) => api.adminListOrders({ ...filters, page }), [filters]);
  const list = useInfiniteList(loadPage);
  const { result } = list;


  return (
    <>
      <h1>Quản lý đơn hàng</h1>
      <form className="admin-filters" onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setFilters({ search: form.get('search').trim(), status: form.get('status'), from: dateAt(form.get('from')), to: dateAt(form.get('to'), true) });
      }}>
        <label className="field">Mã đơn <input name="search" maxLength={36} /></label>
        <label className="field">Trạng thái <select name="status">
          <option value="">Tất cả</option>{Object.entries(ORDER_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label className="field">Từ ngày <input type="date" name="from" /></label>
        <label className="field">Đến ngày <input type="date" name="to" /></label>
        <button className="btn btn-yellow">Lọc</button>
      </form>
      {result && <>
        <div className="table-wrap">
          <table className="admin-table">
            <thead><tr><th>Mã đơn</th><th>Ngày đặt</th><th>Trạng thái</th><th>Thanh toán mô phỏng</th><th>Tổng</th></tr></thead>
            <tbody>{result.items.map((row) => <tr key={row.id}>
              <td><Link to={row.id}>#{row.id.slice(0, 8)}</Link></td><td>{formatDate(row.createdAt)}</td>
              <td>{ORDER_LABELS[row.status]}</td><td>{paymentLabel(row)}</td><td>{formatPrice(row.totalAmount)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
      <ListContinuation {...list} endMessage="Đã xem hết đơn hàng." emptyMessage="Chưa có đơn hàng phù hợp." />
    </>
  );
}

function OrderAdminDetail({ id }) {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api.getOrder(id).then((value) => active && setOrder(value)).catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [id]);

  async function act(action) {
    setError('');
    setBusy(true);
    try { setOrder(await action()); }
    catch (err) {
      setError(err.message);
      await api.getOrder(id).then(setOrder).catch(() => {});
    } finally { setBusy(false); }
  }

  return (
    <>
      <Link to="/admin/orders">Về danh sách đơn</Link>
      <h1>Đơn #{id.slice(0, 8)}</h1>
      {error && <p className="state error" role="alert">{error}</p>}
      {order && <section className="panel">
        <p>Khách hàng · {order.shippingName} <small>({order.userId})</small></p>
        <OrderSummary order={order} />
        <div className="admin-actions">
          {!order.processing && NEXT[order.status]?.map((status) => <button type="button" className="btn btn-yellow" key={status} disabled={busy}
            onClick={() => act(() => api.updateOrder(id, status))}>
            {status === 'APPROVED' ? (order.paymentMethod === 'COD' ? 'Duyệt đơn COD' : 'Duyệt đơn')
              : status === 'DELIVERED' && order.paymentMethod === 'COD' ? 'Xác nhận đã giao và thu tiền' : ORDER_LABELS[status]}
          </button>)}
          <button type="button" className="btn btn-light" disabled={busy} onClick={() => act(() => api.getOrder(id))}>Tải lại</button>
          {!order.processing && ['AWAITING_APPROVAL', 'PAID', 'APPROVED', 'PROCESSING', 'PAYMENT_FAILED'].includes(order.status) && (
            <button type="button" className="btn btn-light" disabled={busy}
              onClick={() => window.confirm('Hủy đơn hàng mô phỏng này?') && act(() => api.cancelOrder(id))}>Hủy đơn</button>
          )}
        </div>
        {!order.processing && ['AWAITING_APPROVAL', 'PAID', 'PENDING'].includes(order.status) && (
          <form className="admin-filters admin-detail" onSubmit={(e) => {
            e.preventDefault();
            const reason = new FormData(e.currentTarget).get('reason');
            act(() => api.rejectOrder(id, reason));
          }}>
            <label className="field">Lý do từ chối <input name="reason" required maxLength={500} /></label>
            <button className="btn btn-light" disabled={busy}>Từ chối đơn</button>
          </form>
        )}
      </section>}
    </>
  );
}

export default function AdminOrders() {
  const { id } = useParams();
  return id ? <OrderAdminDetail key={id} id={id} /> : <OrderAdminList />;
}
