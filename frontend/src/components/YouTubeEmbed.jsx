// Embeds a YouTube video with the official player (privacy-enhanced domain). Nothing is downloaded or copied.
export function youtubeId(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname === 'youtu.be') return u.pathname.slice(1) || null;
    if (u.hostname.endsWith('youtube.com') || u.hostname.endsWith('youtube-nocookie.com')) {
      if (u.searchParams.get('v')) return u.searchParams.get('v');
      const m = /^\/(?:embed|shorts)\/([\w-]{6,})/.exec(u.pathname);
      return m ? m[1] : null;
    }
  } catch { /* not a URL */ }
  return null;
}

export const youtubeThumb = (url) => {
  const id = youtubeId(url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
};

export default function YouTubeEmbed({ url, title }) {
  const id = youtubeId(url);
  if (!id) return null;
  return (
    <div className="yt">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${id}`}
        title={title || 'Video hướng dẫn'}
        loading="lazy"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    </div>
  );
}
