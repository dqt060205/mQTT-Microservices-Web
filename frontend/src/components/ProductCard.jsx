import { Link } from 'react-router-dom';
import ProductImage from './ProductImage.jsx';
import AddToCartButton from './AddToCartButton.jsx';
import { categoryLabel, categoryOf, formatPrice, stars } from '../utils/format.js';

export default function ProductCard({ product }) {
  const soldOut = product.stock != null && product.stock <= 0;
  const cat = categoryOf(product);
  return (
    <article className="card">
      <Link to={`/products/${product.id}`} className="card-link">
        <ProductImage product={product} />
        {cat && <span className="card-cat">{categoryLabel(cat)}</span>}
        <h3>{product.name}</h3>
        {product.rating != null && (
          <p className="rating" aria-label={`${product.rating} trên 5 sao`}>
            <span>{stars(product.rating)}</span> {product.reviewCount?.toLocaleString()}
          </p>
        )}
        <p className="price">{formatPrice(product.price)}</p>
        {soldOut ? <p className="out">Hết hàng</p> : product.stock != null && (
          <p className={product.stock <= (product.lowStockThreshold ?? 10) ? 'low' : 'instock'}>
            {product.stock <= (product.lowStockThreshold ?? 10) ? 'Sắp hết' : 'Còn hàng'} · {product.stock}
          </p>
        )}
      </Link>
      <AddToCartButton productId={product.id} disabled={soldOut} />
    </article>
  );
}
