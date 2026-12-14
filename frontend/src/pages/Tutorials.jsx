import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api';
import ListContinuation, { useInfiniteList } from '../components/ListContinuation.jsx';
import { difficultyLabel } from '../utils/format.js';
import { youtubeThumb } from '../components/YouTubeEmbed.jsx';
import { safeHttpUrl } from '../utils/sanitize.js';
import '../starter.css';

const TOPICS = ['ESP32', 'Arduino', 'Cảm biến', 'Điều khiển', 'Không dây', 'Hiển thị', 'STM32 & Pico'];
const PAGE_SIZE = 9;

export default function Tutorials() {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || '';
  const q = params.get('q') || '';
  const firstPage = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const [text, setText] = useState(q);
  const loadPage = useCallback((page) => api.listTutorials({ q, category, page, limit: PAGE_SIZE }), [q, category]);
  const list = useInfiniteList(loadPage, { enabled: Boolean(api.listTutorials), firstPage });

  useEffect(() => setText(q), [q]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) (v ? next.set(k, String(v)) : next.delete(k));
    next.delete('page');
    setParams(next);
  };

  if (!api.listTutorials) {
    return <p className="state">Kết nối cửa hàng để xem danh sách hướng dẫn.</p>;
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

      <div className="tut-grid">
        {list.result?.items.map((t) => {
          const videoThumb = youtubeThumb(t.videoUrl);
          const thumb = safeHttpUrl(t.imageUrl) || videoThumb || '/images/tutorial-project.png';
          return (
            <Link key={t.id} to={`/tutorials/${t.slug}`} className="tut-card">
              <img src={thumb} alt="" loading="lazy" onError={(e) => {
                if (!e.currentTarget.src.endsWith('/images/tutorial-project.png')) e.currentTarget.src = '/images/tutorial-project.png';
              }} />
              <div className="tut-body">
                <h3>{t.title}</h3>
                <p>{t.excerpt}</p>
                <small>{difficultyLabel(t.difficulty)} · {t.readTime} phút{videoThumb ? ' · có video' : ''}</small>
              </div>
            </Link>
          );
        })}
      </div>
      <ListContinuation {...list} endMessage={category ? `Đã xem hết hướng dẫn về ${category}.` : 'Đã xem hết hướng dẫn.'}
        emptyMessage="Chưa có hướng dẫn phù hợp." />
    </>
  );
}
