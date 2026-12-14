import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api';
import YouTubeEmbed, { youtubeId } from '../components/YouTubeEmbed.jsx';
import { difficultyLabel, formatPrice } from '../utils/format.js';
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
        if (!t.materials?.length && t.productId) {
          api.getProduct(t.productId).then((p) => alive && setProduct(p)).catch(() => {});
        }
      })
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [slug]);

  if (!api.getTutorialBySlug) return <p className="state">Chế độ mô phỏng chưa có trang hướng dẫn.</p>;
  if (error) return <p className="state error">{error} <Link to="/tutorials">Về danh sách hướng dẫn</Link></p>;
  if (!tutorial) return <p className="state">Đang tải…</p>;
  const videoId = youtubeId(tutorial.videoUrl);
  const materials = tutorial.materials ?? [];

  return (
    <article className="tut-page">
      <p className="crumbs"><Link to="/tutorials">Hướng dẫn</Link>{tutorial.category && <> › <Link to={`/tutorials?category=${encodeURIComponent(tutorial.category)}`}>{tutorial.category}</Link></>}</p>
      <h1>{tutorial.title}</h1>
      <p className="tut-meta">{difficultyLabel(tutorial.difficulty)} · {tutorial.readTime} phút</p>

      {videoId ? <YouTubeEmbed url={tutorial.videoUrl} title={tutorial.title} /> : (
        <img className="tut-cover" src={safeHttpUrl(tutorial.imageUrl) || '/images/tutorial-project.png'} alt="" />
      )}
      {videoId && (
        <p className="tut-credit">
          {tutorial.authorName && <>Video của kênh <b>{tutorial.authorName}</b>. </>}
          <a href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer">Xem trên YouTube</a>
        </p>
      )}

      {tutorial.excerpt && <p className="tut-lead">{tutorial.excerpt}</p>}
      {materials.length > 0 && (
        <section className="tut-product" aria-labelledby="tutorial-materials">
          <h2 id="tutorial-materials">Linh kiện và dụng cụ cần chuẩn bị</h2>
          <ul className="tut-materials">
            {materials.map(({ name, quantity, productId, sku, note }) => (
              <li key={name}>
                <span className="tut-quantity">×{quantity}</span>
                <div>
                  {productId ? <Link to={`/products/${productId}`}>{name}</Link>
                    : sku ? <Link to={`/?q=${encodeURIComponent(sku)}`}>{name}</Link> : <strong>{name}</strong>}
                  {note && <small>{note}</small>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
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
