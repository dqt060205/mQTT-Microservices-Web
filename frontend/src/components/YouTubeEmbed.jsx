import { useState } from 'react';

// The thumbnail is visible before the visitor chooses to load the official player.
export function youtubeId(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (!['http:', 'https:'].includes(u.protocol)) return null;
    const hosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'];
    const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : hosts.includes(u.hostname)
      ? (u.pathname === '/watch' ? u.searchParams.get('v') : /^\/(?:embed|shorts)\/([^/]+)\/?$/.exec(u.pathname)?.[1])
      : null;
    return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
  } catch { /* not a URL */ }
  return null;
}

export const youtubeThumb = (url) => {
  const id = youtubeId(url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
};

export default function YouTubeEmbed({ url, title }) {
  const id = youtubeId(url);
  const [playing, setPlaying] = useState(null);
  if (!id) return null;
  if (playing !== id) {
    return (
      <div className="yt">
        <button type="button" className="yt-preview" aria-label={`Phát video ${title || 'hướng dẫn'}`} onClick={() => setPlaying(id)}>
          <img src={youtubeThumb(url)} alt="" loading="lazy" onError={(e) => {
            if (!e.currentTarget.src.endsWith('/images/tutorial-project.png')) e.currentTarget.src = '/images/tutorial-project.png';
          }} />
          <span aria-hidden="true">▶ Phát video</span>
        </button>
      </div>
    );
  }
  return (
    <div className="yt">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
        title={title || 'Video hướng dẫn'}
        loading="lazy"
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    </div>
  );
}
