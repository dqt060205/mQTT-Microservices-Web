import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import ProductImage from '../components/ProductImage.jsx';
import ListContinuation, { useInfiniteList } from '../components/ListContinuation.jsx';
import { categoryLabel, categoryOf, formatPrice } from '../utils/format.js';

const PAGE_SIZE = 10;

export default function AdminProducts({ inventory = false }) {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState(''); // applied search
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState({
    category: '', stockStatus: '', sortBy: inventory ? 'stock' : 'createdAt', sortOrder: inventory ? 'asc' : 'desc',
  });

  useEffect(() => {
    if (api.adminListProducts) api.listCategories().then(setCategories).catch((e) => setError(e.message));
  }, []);

  const loadPage = useCallback((page) => api.adminListProducts
    ? api.adminListProducts({ ...filters, search: term, page, limit: PAGE_SIZE })
    : api.searchProducts({ q: term, page, limit: PAGE_SIZE, sort: 'newest' }), [term, filters]);
  const list = useInfiniteList(loadPage);
  const { result } = list;

  const remove = async (p) => {
    if (!window.confirm(`Ẩn sản phẩm "${p.name}"?`)) return;
    setBusyId(p.id);
    setError('');
    try {
      await api.deleteProduct(p.id);
      list.reload();
    } catch (e) { setError(e.message); }
    setBusyId(null);
  };

  const search = (e) => { e.preventDefault(); setError(''); setTerm(q.trim()); };
  const updateFilter = (key, value) => {
    setError('');
    setFilters((current) => ({ ...current, [key]: value }));
  };

  return (
    <div className="admin">
      <div className="admin-head">
        <h1>{inventory ? 'Kho hàng' : 'Quản lý sản phẩm'}</h1>
        {!inventory && <Link to="/admin/products/new" className="btn btn-yellow">Thêm sản phẩm</Link>}
      </div>

      <form className="admin-search" onSubmit={search} role="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên, mã SKU hoặc mô tả" aria-label="Tìm sản phẩm" maxLength={160} />
        <button className="btn btn-light">Tìm</button>
      </form>
      {api.adminListProducts && <div className="admin-filters">
        <label className="field">Danh mục <select value={filters.category} onChange={(e) => updateFilter('category', e.target.value)}>
          <option value="">Tất cả</option>{categories.map((c) => <option key={c.id} value={c.id}>{categoryLabel(c.name)}</option>)}
        </select></label>
        {inventory && <label className="field">Tồn kho <select value={filters.stockStatus} onChange={(e) => updateFilter('stockStatus', e.target.value)}>
          <option value="">Tất cả</option><option value="out">Hết hàng</option><option value="low">Sắp hết</option><option value="available">Còn hàng</option>
        </select></label>}
        <label className="field">Sắp xếp <select value={filters.sortBy} onChange={(e) => updateFilter('sortBy', e.target.value)}>
          <option value="createdAt">Ngày tạo</option><option value="name">Tên</option>
          {inventory ? <option value="stock">Tồn khả dụng</option> : <option value="price">Giá bán</option>}
        </select></label>
        <label className="field">Thứ tự <select value={filters.sortOrder} onChange={(e) => updateFilter('sortOrder', e.target.value)}>
          <option value="asc">Tăng dần</option><option value="desc">Giảm dần</option>
        </select></label>
      </div>}

      {error && <p className="state error">{error}</p>}

      {result && result.items.length > 0 && (
        <div className="table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Ảnh</th><th>Sản phẩm</th><th>Danh mục</th>
                {inventory ? <><th className="num">Tồn khả dụng</th><th className="num">Ngưỡng cảnh báo</th><th>Trạng thái kho</th></>
                  : <><th className="num">Giá bán</th><th>Kinh doanh</th></>}
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((p) => (
                <tr key={p.id}>
                  <td><ProductImage product={p} size="xs" /></td>
                  <td><b>{p.name}</b><br /><small>{p.sku || '—'}</small></td>
                  <td>{categoryLabel(categoryOf(p)) || '—'}</td>
                  {inventory ? <>
                    <td className="num">{p.stock}</td>
                    <td className="num">{p.lowStockThreshold}</td>
                    <td>{p.stock <= 0 ? <span className="out">Hết hàng</span> : p.stock <= p.lowStockThreshold
                      ? <span className="low">Sắp hết</span> : <span className="instock">Còn hàng</span>}</td>
                  </> : <>
                    <td className="num">{formatPrice(p.price)}</td>
                    <td>{p.isActive === false ? 'Đã ẩn' : 'Đang bán'}</td>
                  </>}
                  <td className="row-actions">
                    {inventory ? <Link to={`/admin/inventory/${p.id}`}>Điều chỉnh và lịch sử</Link> : <>
                      <Link to={`/admin/products/${p.id}/edit`}>Sửa</Link>
                      {p.isActive !== false && <button className="linkbtn danger" disabled={busyId === p.id} onClick={() => remove(p)}>
                        {busyId === p.id ? 'Đang lưu…' : 'Ẩn'}
                      </button>}
                    </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ListContinuation {...list} endMessage={inventory ? 'Đã xem hết mặt hàng trong danh sách kho.' : 'Đã xem hết sản phẩm trong danh sách quản lý.'}
        emptyMessage="Chưa có sản phẩm phù hợp." />
    </div>
  );
}
