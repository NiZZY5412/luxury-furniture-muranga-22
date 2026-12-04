
import { useWishlist } from "../context/WishlistContext";

export default function ShopProductCard({
  product,
  onAddToCart,
  onWishlist,
  onEnquire,
}) {
  const { isWishlisted, toggleWishlist } = useWishlist();

  const saved = isWishlisted(product.id);
  const image = product.images?.[0] || product.image;

  const priceAvailable =
    product.price !== null &&
    product.price !== undefined &&
    product.price !== "";

  const price = Number(product.price);

  const canAddToCart =
    priceAvailable &&
    Number.isFinite(price) &&
    price >= 0 &&
    product.availability !== "out_of_stock";

  const isPreOrder = product.availability === "pre_order";

  const handleEnquiry = () => {
    onEnquire?.(product);
  };

  return (
    <article className="shop-product-card">

      <a
        href={`/product/${product.id}`}
        className="shop-product-image"
      >
        {image ? (
          <img
            src={image}
            alt={product.name}
            loading="lazy"
          />
        ) : (
          <div className="product-image-placeholder">
            Product image unavailable
          </div>
        )}

        {product.badge && (
          <span className="shop-product-badge">
            {product.badge}
          </span>
        )}

        {!product.badge && product.is_featured && (
          <span className="shop-product-badge">
            Featured
          </span>
        )}
      </a>

      <button
        type="button"
        className={`shop-wishlist-button ${saved ? "saved" : ""}`}
        onClick={() => {
          toggleWishlist(product);
          onWishlist?.(product);
        }}
        aria-label={
          saved ? "Remove from wishlist" : "Add to wishlist"
        }
        aria-pressed={saved}
      >
        {saved ? "♥" : "♡"}
      </button>

      <div className="shop-product-details">

        <span className="shop-product-category">
          {product.category || "Furniture"}
        </span>

        <a href={`/product/${product.id}`}>
          <h3>{product.name}</h3>
        </a>

        <p className="shop-product-description">
          {product.description || "Discover this furniture piece."}
        </p>

        <div className="shop-product-bottom">

          <strong>
            {priceAvailable && Number.isFinite(price)
              ? `KSh ${price.toLocaleString("en-KE")}`
              : "Contact for Price"}
          </strong>

          {product.availability === "out_of_stock" ? (
            <button
              type="button"
              className="shop-add-button"
              disabled
            >
              <span>Out of Stock</span>
            </button>
          ) : canAddToCart ? (
            <button
              type="button"
              className="shop-add-button"
              onClick={() => onAddToCart?.(product)}
              disabled={!onAddToCart}
            >
              ♧ <span>{isPreOrder ? "Pre-order" : "Add to Bag"}</span>
            </button>
          ) : (
            <button
              type="button"
              className="shop-add-button"
              onClick={handleEnquiry}
              disabled={!onEnquire}
            >
              <span>Enquire</span>
            </button>
          )}

        </div>
      </div>
    </article>
  );
}
