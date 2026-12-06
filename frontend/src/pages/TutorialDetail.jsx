import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api';
import YouTubeEmbed from '../components/YouTubeEmbed.jsx';
import { formatPrice } from '../utils/format.js';
import { safeHttpUrl } from '../utils/sanitize.js';
import '../starter.css';

export default function TutorialDetail() {
  const { slug } = useParams();
  const [tutorial, setTutorial] = useState(null);
  const [product, setProduct] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!api.getTutorialBySlug) return undefined;
    let alive = true;
    setTutorial(null); setProduct(null); setError('');
    api.getTutorialBySlug(slug)
      .then((t) => {
        if (!alive) return;
        setTutorial(t);
        if (t.productId) api.getProduct(t.productId).then((p) => alive && setProduct(p)).catch(() => {});
      })
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [slug]);

  if (!api.getTutorialBySlug) return <p className="state">Chế độ demo chưa có trang hướng dẫn.</p>;
  if (error) return <p className="state error">{error} <Link to="/tutorials">Về danh sách hướng dẫn</Link></p>;
  if (!tutorial) return <p className="state">Đang tải…</p>;

  return (
    <article className="tut-page">
      <p className="crumbs"><Link to="/tutorials">Hướng dẫn</Link>{tutorial.category && <> › <Link to={`/tutorials?category=${encodeURIComponent(tutorial.category)}`}>{tutorial.category}</Link></>}</p>
      <h1>{tutorial.title}</h1>
      <p className="tut-meta">{tutorial.difficulty} · {tutorial.readTime} phút</p>

      <YouTubeEmbed url={tutorial.videoUrl} title={tutorial.title} />
      {safeHttpUrl(tutorial.videoUrl) && (
        <p className="tut-credit">
          Video của kênh <b>{tutorial.authorName}</b> trên YouTube. <a href={safeHttpUrl(tutorial.videoUrl)} target="_blank" rel="noopener noreferrer">Xem trên YouTube</a>
        </p>
      )}

      {tutorial.excerpt && <p className="tut-lead">{tutorial.excerpt}</p>}
      <div className="tut-content">{tutorial.content}</div>

      {product && (
        <aside className="tut-product">
          <p className="starter-label">Linh kiện cho bài này</p>
          <Link to={`/products/${product.id}`}><b>{product.name}</b></Link> · {formatPrice(product.price)}
        </aside>
      )}
    </article>
  );
}
