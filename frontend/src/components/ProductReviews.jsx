import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDate, stars } from '../utils/format.js';
import ListContinuation, { useInfiniteList } from './ListContinuation.jsx';

const EMPTY = { rating: 5, content: '' };

export default function ProductReviews({ productId, onUpdated }) {
  const { user } = useAuth();
  const [filters, setFilters] = useState({ rating: '', sort: 'desc' });
  const [mine, setMine] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const editing = mine?.status === 'VISIBLE';

  const loadPage = useCallback((page) => api.listReviews(productId, { ...filters, page }), [productId, filters]);
  const list = useInfiniteList(loadPage);
  const { result: data } = list;

  useEffect(() => {
    let active = true;
    if (user) {
      api.getMyReview(productId).then((value) => {
        if (!active) return;
        setMine(value);
        setForm(value?.status === 'VISIBLE' ? { rating: value.rating, content: value.content } : EMPTY);
      }).catch((err) => active && setError(err.message));
    } else {
      setMine(null);
      setForm(EMPTY);
    }
    return () => { active = false; };
  }, [productId, user, revision]);

  async function write(e, remove = false) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (remove) await api.deleteReview(productId);
      else await api.saveReview(productId, editing, form);
      list.reload();
      setRevision((current) => current + 1);
      onUpdated();
    } catch (err) {
      setError(err.status === 403 ? 'Bạn có thể đánh giá sau khi đơn mua sản phẩm này đã hoàn thành.' : err.message);
    } finally { setBusy(false); }
  }

  return (
    <section className="panel reviews" aria-labelledby="review-heading">
      <h2 id="review-heading">Đánh giá sản phẩm</h2>
      {data && <p>{data.count ? `${data.average.toFixed(1)}/5 · ${data.count} đánh giá` : 'Chưa có đánh giá.'}</p>}
      {data && <div className="review-distribution">
        {[5, 4, 3, 2, 1].map((rating) => (
          <label key={rating}>{rating} sao <meter min="0" max={data.count || 1} value={data.distribution[rating]} /> {data.distribution[rating]}</label>
        ))}
      </div>}
      <div className="field-row">
        <label className="field">Số sao <select value={filters.rating} onChange={(e) => setFilters({ ...filters, rating: e.target.value })}>
          <option value="">Tất cả</option>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} sao</option>)}
        </select></label>
        <label className="field">Sắp xếp <select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
          <option value="desc">Mới nhất</option><option value="asc">Cũ nhất</option>
        </select></label>
      </div>
      {error && <p className="state error" role="alert">{error}</p>}
      {data?.items.map((review) => (
        <article key={review.id} className="review-item">
          <b>{review.displayName}</b> <small>· Đã mua hàng · {formatDate(review.createdAt)}</small>
          <div className="rating" aria-label={`${review.rating} sao`}>{stars(review.rating)}</div>
          <p>{review.content}</p>
        </article>
      ))}
      <ListContinuation {...list} endMessage="Đã xem hết đánh giá phù hợp." emptyMessage={data?.count ? "Chưa có đánh giá ở mức sao này." : undefined} />
      {user ? mine?.status === 'HIDDEN' ? <p>Đánh giá của bạn đang được ẩn sau khi kiểm duyệt.</p> : (
        <form className="review-form" onSubmit={write}>
          <h3>{editing ? 'Sửa đánh giá của bạn' : 'Viết đánh giá'}</h3>
          <p>Dành cho người mua có đơn hàng đã hoàn thành.</p>
          <label className="field">Số sao <select value={form.rating} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}>
            {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} sao</option>)}
          </select></label>
          <label className="field">Nội dung <textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required maxLength={2000} rows={4} /></label>
          <button className="btn btn-yellow" disabled={busy}>Lưu đánh giá</button>
          {editing && <button type="button" className="btn btn-light" disabled={busy} onClick={(e) => write(e, true)}>Xóa đánh giá</button>}
        </form>
      ) : <Link to="/login" state={{ from: `/products/${productId}` }}>Đăng nhập để viết đánh giá</Link>}
    </section>
  );
}
