import { useEffect, useMemo, useState } from "react";
import ProductFilters from "../components/ProductFilters";
import ShopProductCard from "../components/ShopProductCard";
import {
  getStorefrontProducts,
  getStorefrontCategories,
} from "../services/productService";
import "../styles/shop.css";

export default function Shop({ onAddToCart }) {
  const [search, setSearch] = useState(
    () => new URLSearchParams(window.location.search).get("search") || ""
  );

  const [category, setCategory] = useState(
    () =>
      new URLSearchParams(window.location.search).get("category") ||
      "All Furniture"
  );

  const [sort, setSort] = useState("featured");
  const [storeCategories, setStoreCategories] = useState([]);
  const [storeProducts, setStoreProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadStorefront() {
      try {
        const [categories, products] = await Promise.all([
          getStorefrontCategories(),
          getStorefrontProducts(),
        ]);

        if (!mounted) return;

        setStoreCategories(categories);
        setStoreProducts(products);
      } catch (error) {
        if (mounted) {
          setLoadError(
            error.message || "Unable to load the furniture catalogue."
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadStorefront();

    return () => {
      mounted = false;
    };
  }, []);

  const categoryNames = [
    "All Furniture",
    ...storeCategories.map((item) => item.name),
  ];

  const filteredProducts = useMemo(() => {
    let result = [...storeProducts];

    if (category !== "All Furniture") {
      result = result.filter(
        (product) =>
          product.category?.toLowerCase() === category.toLowerCase()
      );
    }

    if (search.trim()) {
      const query = search.toLowerCase();

      result = result.filter((product) =>
        [product.name, product.category, product.description]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(query))
      );
    }

    if (sort === "name-asc") {
      result.sort((a, b) => a.name.localeCompare(b.name));
    }

    if (sort === "price-asc") {
      result.sort(
        (a, b) =>
          (a.price == null ? Infinity : Number(a.price)) -
          (b.price == null ? Infinity : Number(b.price))
      );
    }

    if (sort === "price-desc") {
      result.sort(
        (a, b) =>
          (b.price == null ? -Infinity : Number(b.price)) -
          (a.price == null ? -Infinity : Number(a.price))
      );
    }

    return result;
  }, [storeProducts, search, category, sort]);

  const resetFilters = () => {
    setSearch("");
    setCategory("All Furniture");
    setSort("featured");
    window.history.replaceState({}, "", "/shop");
  };

  const selectCategory = (name) => {
    setCategory(name);

    const url =
      name === "All Furniture"
        ? "/shop"
        : `/shop?category=${encodeURIComponent(name)}`;

    window.history.replaceState({}, "", url);
  };

  return (
    <main className="shop-page">
      <section className="shop-hero">
        <span>DISCOVER EXCEPTIONAL LIVING</span>
        <h1>
          The Furniture <em>Collection</em>
        </h1>
        <p>
          Explore furniture designed to bring comfort, elegance and character
          into your space.
        </p>
      </section>

      <section className="shop-content">
        <div className="shop-heading">
          <div>
            <span className="shop-eyebrow">OUR COLLECTIONS</span>
            <h2>Shop by Category</h2>
          </div>
          <span className="product-count">
            {filteredProducts.length} products
          </span>
        </div>

        {!loading && !loadError && (
          <div className="shop-category-grid">
            {storeCategories.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`shop-category-card ${
                  category === item.name ? "selected" : ""
                }`}
                onClick={() => selectCategory(item.name)}
              >
                {item.image ? (
                  <img src={item.image} alt={item.name} />
                ) : (
                  <div className="shop-category-placeholder">LF</div>
                )}

                <span>{item.name}</span>
              </button>
            ))}
          </div>
        )}

        <div className="shop-heading">
          <div>
            <span className="shop-eyebrow">CURATED FOR YOUR HOME</span>
            <h2>Explore Our Furniture</h2>
          </div>
        </div>

        <ProductFilters
          search={search}
          setSearch={setSearch}
          category={category}
          setCategory={selectCategory}
          sort={sort}
          setSort={setSort}
          categories={categoryNames}
        />

        {loading && (
          <div className="shop-empty-state">
            <h3>Loading our collection...</h3>
            <p>Preparing the latest published furniture.</p>
          </div>
        )}

        {loadError && (
          <div className="shop-empty-state">
            <h3>Catalogue unavailable</h3>
            <p>{loadError}</p>
            <button onClick={() => window.location.reload()}>Try Again</button>
          </div>
        )}

        {!loading && !loadError && filteredProducts.length > 0 && (
          <div className="shop-product-grid">
            {filteredProducts.map((product) => (
              <ShopProductCard
                key={product.id}
                product={product}
                onAddToCart={onAddToCart}
              />
            ))}
          </div>
        )}

        {!loading && !loadError && filteredProducts.length === 0 && (
          <div className="shop-empty-state">
            <h3>No furniture found</h3>
            <p>
              Published furniture will appear here. Try another category or
              search.
            </p>
            <button onClick={resetFilters}>Reset Filters</button>
          </div>
        )}
      </section>
    </main>
  );
}
