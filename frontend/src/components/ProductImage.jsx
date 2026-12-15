import { useEffect, useState } from 'react';
import { emojiOf, categoryOf } from '../utils/format.js';
import { safeHttpUrl } from '../utils/sanitize.js';
import { catalogPhoto } from '../data/catalogImages.js';

export default function ProductImage({ product, size = 'md' }) {
  const imagePath = product.imageUrl?.match?.(/^\/api\/products\/[0-9a-f-]{36}\/image$/i);
  const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
  const safeSrc = imagePath ? `${apiBase}${imagePath[0].slice(4)}` : safeHttpUrl(product.imageUrl);
  const photo = catalogPhoto(product);
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [safeSrc]);

  if (safeSrc && !failed) {
    return (
      <img
        className={`pimg pimg-${size}`}
        src={safeSrc}
        alt={product.name}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return photo ? (
    <div className={`pimg pimg-${size} pimg-catalog`} role="img" aria-label={`Ảnh minh họa ${product.name}`}>
      <span style={photo} aria-hidden="true" />
    </div>
  ) : (
    <div className={`pimg pimg-${size} cat-${categoryOf(product)}`} role="img" aria-label={product.name}>
      <span>{emojiOf(product)}</span>
    </div>
  );
}
