import ProductDetails from "./ProductDetails";
import ProductReviews from "./ProductReviews";

export default function ProductDetailsWithReviews({ onAddToCart }) {
  const productId = window.location.pathname.split("/").filter(Boolean).pop();
  return <><ProductDetails onAddToCart={onAddToCart} /><ProductReviews productId={productId} /></>;
}
