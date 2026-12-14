import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { isMock } from '../api';
import ProductCard from '../components/ProductCard.jsx';
import ProductFilters from '../components/ProductFilters.jsx';
import ListContinuation, { useInfiniteList } from '../components/ListContinuation.jsx';
import StarterGuides from '../components/StarterGuides.jsx';
import { catalogPhoto } from '../data/catalogImages.js';
import { CATEGORIES, categoryLabel } from '../utils/format.js';

const PAGE_SIZE = 8;
const PASSIVE_IMAGES = { 'Điện trở': 'MQTT-RES-220R-025W', 'Cuộn cảm': 'MQTT-IND-10UH', 'Tụ điện': 'MQTT-CAP-100NF' };
const toNum = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

export default function Home() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'newest';
  const minPrice = toNum(params.get('min'));
  const maxPrice = toNum(params.get('max'));
  const inStock = params.get('stock') === '1';
  const firstPage = Math.max(1, parseInt(params.get('page'), 10) || 1);

  const [categories, setCategories] = useState([]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [category]);

  useEffect(() => {
    if (isMock) return undefined;
    let alive = true;
    api.listCategories().then((list) => alive && setCategories(list)).catch(() => {});
    return () => { alive = false; };
  }, []);

  const loadPage = useCallback((page) => api.searchProducts({
    q, category, sort, minPrice, maxPrice, inStock, page, limit: PAGE_SIZE,
  }), [q, category, sort, minPrice, maxPrice, inStock]);
  const list = useInfiniteList(loadPage, { firstPage });

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === '' || value == null) next.delete(key);
      else next.set(key, String(value));
    }
    next.delete('page');
    setParams(next);
  };
  const clearFilters = () => update({ sort: '', min: '', max: '', stock: '' });

  const filtersActive = sort !== 'newest' || minPrice !== undefined || maxPrice !== undefined || inStock;
  const browsing = q || category || filtersActive || firstPage > 1;
  const total = list.result?.pagination.total;
  const tiles = isMock ? CATEGORIES.map((name) => ({ name, slug: name })) : categories;
  const categoryName = category && categoryLabel(tiles.find((item) =>
    item.slug?.toLowerCase() === category.toLowerCase() || item.name.toLowerCase() === category.toLowerCase())?.name ?? category);

  return (
    <>
      {!browsing && (
        <>
          <section className="hero">
            <h1>Linh kiện cho dự án IoT của bạn</h1>
            <p>Tìm bo mạch, cảm biến và mô-đun không dây cùng hướng dẫn thực hành.</p>
            <div className="hero-actions">
              <Link to="/?category=Boards" className="btn btn-yellow">Xem bo mạch</Link>
              <Link to="/tutorials" className="btn btn-ghost">Xem hướng dẫn thực hành</Link>
            </div>
          </section>
          <section className="tiles" aria-label="Danh mục linh kiện">
            {tiles.map(({ name, slug }) => (
              <Link key={slug} to={`/?category=${encodeURIComponent(slug)}`}
                className={`tile cat-${CATEGORIES.find((value) => value.toLowerCase() === slug.toLowerCase()) ?? 'Accessories'}`}>
                <span className="category-image" style={catalogPhoto({ sku: PASSIVE_IMAGES[name] })} aria-hidden="true" />
                {categoryLabel(name)}
              </Link>
            ))}
          </section>
          <StarterGuides />
        </>
      )}

      <h2 className="section-title">
        {browsing
          ? `${total ?? '…'} sản phẩm${q ? ` cho “${q}”` : ''}${categoryName ? ` · ${categoryName}` : ''}`
          : 'Tất cả sản phẩm'}
      </h2>

      <ProductFilters
        sort={sort} min={minPrice} max={maxPrice} inStock={inStock}
        active={filtersActive} onChange={update} onClear={clearFilters}
      />

      <div className="grid">
        {list.result?.items.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
      <ListContinuation {...list} endMessage={categoryName ? `Đã xem hết sản phẩm trong danh mục ${categoryName}.` : 'Đã xem hết sản phẩm.'}
        emptyMessage={categoryName ? `Danh mục ${categoryName} chưa có sản phẩm phù hợp.` : 'Chưa có sản phẩm phù hợp.'} />
    </>
  );
}
