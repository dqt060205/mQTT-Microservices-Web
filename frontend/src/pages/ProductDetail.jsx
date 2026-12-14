import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api';
import ProductImage from '../components/ProductImage.jsx';
import ProductReviews from '../components/ProductReviews.jsx';
import AddToCartButton from '../components/AddToCartButton.jsx';
import { useAddToCart } from '../context/CartContext.jsx';
import YouTubeEmbed, { youtubeThumb } from '../components/YouTubeEmbed.jsx';
import { categoryLabel, categoryOf, difficultyLabel, formatPrice, stars } from '../utils/format.js';
import { safeHttpUrl } from '../utils/sanitize.js';

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const addToCart = useAddToCart();
  const [product, setProduct] = useState(null);
  const [tutorials, setTutorials] = useState([]);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState('');
  const [stockError, setStockError] = useState('');

  const refreshProduct = () => api.getProduct(id).then((next) => {
    setProduct(next);
    setQty((quantity) => Math.max(1, Math.min(quantity, next.stock ?? quantity)));
  }).catch((err) => setStockError(err.message));

  useEffect(() => {
    let alive = true;
    setProduct(null);
    setError('');
    setStockError('');
    setQty(1);
    api.getProduct(id).then((p) => alive && setProduct(p)).catch((e) => alive && setError(e.message));
    api.getTutorialsByProduct(id).then((t) => alive && setTutorials(t)).catch(() => {});
    return () => { alive = false; };
  }, [id]);

  if (error) return <p className="state error">{error} <Link to="/">Về danh sách sản phẩm</Link></p>;
  if (!product) return <p className="state">Đang tải…</p>;

  const soldOut = product.stock != null && product.stock <= 0;
  const maxQty = Math.min(product.stock ?? 10, 10);

  const buyNow = async () => {
    try {
      if (await addToCart(product.id, qty)) navigate('/checkout');
    } catch (err) { setStockError(err.message); await refreshProduct(); }
  };

  return (
    <>
      <p className="crumbs"><Link to="/">Sản phẩm</Link> › <Link to={`/?category=${encodeURIComponent(categoryOf(product))}`}>{categoryLabel(categoryOf(product))}</Link></p>
      <div className="detail">
        <ProductImage product={product} size="lg" />

        <section className="detail-info">
          <h1>{product.name}</h1>
          {product.rating != null && (
            <p className="rating"><span>{stars(product.rating)}</span> {Number(product.rating).toFixed(1)} · {product.reviewCount?.toLocaleString()} đánh giá</p>
          )}
          <hr />
          <p className="price price-lg">{formatPrice(product.price)}</p>
          <p>{product.description}</p>
          {product.bullets?.length > 0 && (
            <>
              <h3>Thông tin linh kiện</h3>
              <ul>{product.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
            </>
          )}
        </section>

        <aside className="buybox">
          <p className="price price-lg">{formatPrice(product.price)}</p>
          {soldOut ? <p className="out">Hết hàng</p> : (
            <p className={product.stock <= (product.lowStockThreshold ?? 10) ? 'low' : 'instock'}>
              {product.stock <= (product.lowStockThreshold ?? 10) ? 'Sắp hết' : 'Còn hàng'} · {product.stock} sản phẩm
            </p>
          )}
          {stockError && <p className="state error" role="alert">{stockError}</p>}
          {!soldOut && (
            <>
              <label className="qty">Số lượng
                <select value={qty} onChange={(e) => setQty(Number(e.target.value))}>
                  {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
              <AddToCartButton productId={product.id} quantity={qty} className="btn btn-yellow btn-block"
                onError={(err) => { setStockError(err.message); refreshProduct(); }} />
              <button className="btn btn-orange btn-block" onClick={buyNow}>Mua ngay</button>
            </>
          )}
        </aside>
      </div>

      {api.listReviews && <ProductReviews key={id} productId={id} onUpdated={refreshProduct} />}
      {tutorials.length > 0 && (
        <section className="tutorials">
          <h2>Hướng dẫn cho sản phẩm này</h2>
          {tutorials[0].videoUrl && (
            <div className="tutorial-feature">
              <YouTubeEmbed url={tutorials[0].videoUrl} title={tutorials[0].title} />
            </div>
          )}
          <div className="tutorial-list">
            {tutorials.map((t) => {
              const thumb = safeHttpUrl(t.imageUrl) || youtubeThumb(t.videoUrl);
              const body = (
                <>
                  {thumb && <img className="tutorial-thumb" src={thumb} alt="" loading="lazy" />}
                  <h3>{t.title}</h3>
                  <p>{t.excerpt ?? t.summary}</p>
                  <small>{difficultyLabel(t.difficulty ?? t.level)} · {t.readTime ?? t.minutes} phút</small>
                </>
              );
              return t.slug ? (
                <Link key={t.id} to={`/tutorials/${t.slug}`} className="tutorial tutorial-link">{body}</Link>
              ) : (
                <article key={t.id} className="tutorial">{body}</article>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
