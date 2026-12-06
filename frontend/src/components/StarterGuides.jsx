import { Link } from 'react-router-dom';
import { STARTER_PATHS } from '../data/starterPaths.js';
import '../starter.css';

// Home page block: "what to buy" and "what to watch" for common starting points.
export default function StarterGuides() {
  return (
    <section className="starter" aria-label="Gợi ý cho người mới">
      <h2 className="section-title">Gợi ý cho người mới bắt đầu</h2>
      <div className="starter-grid">
        {STARTER_PATHS.map((s) => (
          <article key={s.id} className="starter-card">
            <h3><span aria-hidden="true">{s.emoji}</span> {s.title}</h3>
            <p>{s.blurb}</p>
            <p className="starter-label">Nên mua</p>
            <ul>
              {s.buy.map((b) => (
                <li key={b.label}><Link to={`/?q=${encodeURIComponent(b.q)}`}>{b.label}</Link></li>
              ))}
            </ul>
            <Link to={`/tutorials?category=${encodeURIComponent(s.learn)}`} className="btn btn-yellow starter-cta">
              Xem video hướng dẫn
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
