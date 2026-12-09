import "../styles/brand-logo.css";

export default function BrandLogo({ className = "", alt = "Luxury Furniture Murang'a" }) {
  return (
    <img
      className={`brand-logo ${className}`.trim()}
      src="/images/luxury-furniture-logo.png"
      alt={alt}
    />
  );
}
