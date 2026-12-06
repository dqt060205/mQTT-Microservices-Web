import { emojiOf, categoryOf } from '../utils/format.js';
import { safeHttpUrl } from '../utils/sanitize.js';

// Uses the product's image when it has one, otherwise a category-tinted placeholder.
export default function ProductImage({ product, size = 'md' }) {
  const safeSrc = safeHttpUrl(product.imageUrl);
  if (safeSrc) {
    return <img className={`pimg pimg-${size}`} src={safeSrc} alt={product.name} />;
  }
  return (
    <div className={`pimg pimg-${size} cat-${categoryOf(product)}`} role="img" aria-label={product.name}>
      <span>{emojiOf(product)}</span>
    </div>
  );
}
