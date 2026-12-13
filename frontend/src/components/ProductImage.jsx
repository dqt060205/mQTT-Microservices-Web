import { useEffect, useState } from 'react';
import { emojiOf, categoryOf } from '../utils/format.js';
import { safeHttpUrl } from '../utils/sanitize.js';

// Uses the product's image when it loads, otherwise falls back to a category-tinted placeholder.
export default function ProductImage({ product, size = 'md' }) {
  const safeSrc = safeHttpUrl(product.imageUrl);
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
  return (
    <div className={`pimg pimg-${size} cat-${categoryOf(product)}`} role="img" aria-label={product.name}>
      <span>{emojiOf(product)}</span>
    </div>
  );
}
