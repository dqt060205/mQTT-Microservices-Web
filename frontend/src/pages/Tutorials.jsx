import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api';
import Pagination from '../components/Pagination.jsx';
import { youtubeThumb } from '../components/YouTubeEmbed.jsx';
import { safeHttpUrl } from '../utils/sanitize.js';
import '../starter.css';

const TOPICS = ['ESP32', 'Arduino', 'Cảm biến', 'Điều khiển', 'Không dây', 'Hiển thị', 'STM32 & Pico'];
const PAGE_SIZE = 9;

export default function Tutorials() {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || '';
  const q = params.get('q') || '';
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const [text, setText] = useState(q);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => setText(q), [q]);

  useEffect(() => {
    if (!api.listTutorials) return undefined; // demo (mock) mode has no tutorials list
    let alive = true;
    setResult(null);
    setError('');
    api.listTutorials({ q, category, page, limit: PAGE_SIZE })
      .then((r) => alive && setResult(r))
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [q, category, page]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) (v ? next.set(k, String(v)) : next.delete(k));
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };

  if (!api.listTutorials) {
    return <p className="state">Chế độ demo (VITE_USE_MOCK=true) chưa có danh sách hướng dẫn. Đặt VITE_USE_MOCK=false để dùng dữ liệu thật.</p>;
  }

  return (
    <>
      <h1>Hướng dẫn và video</h1>
      <form className="tut-search" onSubmit={(e) => { e.preventDefault(); update({ q: text.trim() }); }} role="search">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Tìm hướng dẫn: ESP32, relay, LoRa…" aria-label="Tìm hướng dẫn" />
        <button className="btn btn-yellow" type="submit">Tìm</button>
      </form>
      <div className="chips" role="group" aria-label="Chủ đề">
        <button className={`chip${category ? '' : ' on'}`} onClick={() => update({ category: '' })}>Tất cả</button>
        {TOPICS.map((t) => (
          <button key={t} className={`chip${category === t ? ' on' : ''}`} onClick={() => update({ category: t })}>{t}</button>
        ))}
      </div>

      {error && <p className="state error">{error}</p>}
      {!error && !result && <p className="state">Đang tải…</p>}
      {result && result.items.length === 0 && <p className="state">Chưa có hướng dẫn phù hợp. <Link to="/tutorials">Xem tất cả</Link></p>}

      <div className="tut-grid">
        {result?.items.map((t) => {
          const thumb = safeHttpUrl(t.imageUrl) || youtubeThumb(t.videoUrl);
          return (
            <Link key={t.id} to={`/tutorials/${t.slug}`} className="tut-card">
              {thumb ? <img src={thumb} alt="" loading="lazy" /> : <div className="tut-noimg" aria-hidden="true">📘</div>}
              <div className="tut-body">
                <h3>{t.title}</h3>
                <p>{t.excerpt}</p>
                <small>{t.difficulty} · {t.readTime} phút{t.videoUrl ? ' · có video' : ''}</small>
              </div>
            </Link>
          );
        })}
      </div>
      {result && <Pagination {...result.pagination} onPage={(n) => { update({ page: n > 1 ? n : '' }); window.scrollTo({ top: 0 }); }} />}
    </>
  );
}
