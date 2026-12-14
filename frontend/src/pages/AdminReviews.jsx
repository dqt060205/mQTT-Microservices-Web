import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import ListContinuation, { useInfiniteList } from '../components/ListContinuation.jsx';
import { formatDate } from '../utils/format.js';

const LABELS = { VISIBLE: 'Đang hiển thị', HIDDEN: 'Đã ẩn', DELETED: 'Người viết đã xóa' };

export default function AdminReviews() {
  const [filters, setFilters] = useState({});
  const loadPage = useCallback((page) => api.adminListReviews({ ...filters, page }), [filters]);
  const list = useInfiniteList(loadPage);
  const { result } = list;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);


  async function moderate(e, row) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const reason = new FormData(e.currentTarget).get('reason');
      await api.moderateReview(row.id, { status: row.status === 'HIDDEN' ? 'VISIBLE' : 'HIDDEN', reason });
      list.reload();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <h1>Kiểm duyệt đánh giá</h1>
      <form className="admin-filters" onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const from = form.get('from');
        const to = form.get('to');
        const endDate = to && new Date(`${to}T00:00:00+07:00`);
        if (endDate) endDate.setUTCDate(endDate.getUTCDate() + 1);
        setFilters({
          search: form.get('search').trim(), rating: form.get('rating'), status: form.get('status'),
          from: from && new Date(`${from}T00:00:00+07:00`).toISOString(), to: endDate && endDate.toISOString(),
        });
      }}>
        <label className="field">Nội dung hoặc sản phẩm <input name="search" maxLength={160} /></label>
        <label className="field">Số sao <select name="rating"><option value="">Tất cả</option>{[5, 4, 3, 2, 1].map((rating) => <option key={rating}>{rating}</option>)}</select></label>
        <label className="field">Trạng thái <select name="status"><option value="">Tất cả</option>{Object.entries(LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="field">Từ ngày <input name="from" type="date" /></label>
        <label className="field">Đến ngày <input name="to" type="date" /></label>
        <button className="btn btn-yellow">Lọc</button>
      </form>
      {error && <p className="state error" role="alert">{error}</p>}
      {result?.items.map((row) => <article key={row.id} className="panel review-item admin-detail">
        <h3><Link to={`/admin/products/${row.product.id}/edit`}>{row.product.name}</Link> · {row.rating} sao</h3>
        <small>{row.displayName} · {formatDate(row.createdAt)} · {LABELS[row.status]}</small>
        <p>{row.content}</p>
        {!!row.moderationLog.length && <details><summary>Lịch sử kiểm duyệt</summary><ul>{row.moderationLog.map((event) => (
          <li key={event.id}>{formatDate(event.createdAt)} · {LABELS[event.action]} · {event.reason} · {event.adminId}</li>
        ))}</ul></details>}
        {row.status !== 'DELETED' && <form className="admin-filters" onSubmit={(e) => moderate(e, row)}>
          <label className="field">Lý do <input name="reason" maxLength={500} required /></label>
          <button className="btn btn-light" disabled={busy}>{row.status === 'HIDDEN' ? 'Hiện lại' : 'Ẩn đánh giá'}</button>
        </form>}
      </article>)}
      <ListContinuation {...list} endMessage="Đã xem hết đánh giá." emptyMessage="Chưa có đánh giá phù hợp." />
    </>
  );
}
