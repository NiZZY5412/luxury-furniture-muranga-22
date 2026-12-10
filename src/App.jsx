
import { useEffect, useState } from "react";
import Shop from "./pages/Shop";
import ProductDetails from "./pages/ProductDetailsWithReviews";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import Wishlist from "./pages/Wishlist";
import AboutPage from "./pages/About";
import Contact from "./pages/Contact";
import CustomerMessages from "./pages/CustomerMessages";
import FAQ from "./pages/FAQ";
import Shipping from "./pages/Shipping";
import Returns from "./pages/Returns";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import Account from "./pages/Account";
import AdminLogin from "./pages/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";
import AdminProducts from "./pages/admin/Products";
import AdminCategories from "./pages/AdminCategories";
import AdminOrders from "./pages/AdminOrders";
import AdminFinance from "./pages/AdminFinance";
import AdminInventory from "./pages/AdminInventory";
import AdminCustomers from "./pages/AdminCustomers";
import AdminCommunications from "./pages/AdminCommunications";
import AdminDelivery from "./pages/AdminDelivery";
import AdminPromotions from "./pages/AdminPromotions";
import AdminStaff from "./pages/AdminStaff";
import AdminContent from "./pages/AdminContent";
import AdminReviews from "./pages/AdminReviews";
import CmsTextPage from "./pages/CmsTextPage";
import ShopProductCard from "./components/ShopProductCard";
import { getStorefrontCategories, getStorefrontProducts } from "./services/productService";
import AdminRoute from "./components/AdminRoute";
import { CartProvider, useCart } from "./context/CartContext";
import { WishlistProvider, useWishlist } from "./context/WishlistContext";
import { useAuth } from "./context/AuthContext";
import { supabase } from "./lib/supabase";
import { useSiteContent } from "./context/SiteContentContext";
import { whatsappLink } from "./config/business";
import BrandLogo from "./components/BrandLogo";

const makeIcon = (symbol) => function Icon({ size = 24 }) {
  return (
    <span
      aria-hidden="true"
      style={{ fontSize: `${Math.max(14, size - 2)}px`, lineHeight: 1 }}
    >
      {symbol}
    </span>
  );
};

const Menu = makeIcon("☰");
const X = makeIcon("×");
const ShoppingBag = makeIcon("♧");
const Search = makeIcon("⌕");
const ArrowUpRight = makeIcon("↗");
const ArrowRight = makeIcon("→");
const Heart = makeIcon("♡");

const MessageCircle = makeIcon("✉");

function useStorefrontCategories() {
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    let mounted = true;

    getStorefrontCategories()
      .then((data) => {
        if (mounted) setCategories(data);
      })
      .catch((error) => {
        console.error("Unable to load storefront categories:", error);
      });

    return () => {
      mounted = false;
    };
  }, []);

  return categories;
}

function Navbar({ cartCount, wishlistCount }) {
  const { user, profile } = useAuth();
  const [messageCount, setMessageCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let mounted = true;
    const loadMessageCount = async () => {
      if (!user || profile?.is_active === false) { if (mounted) setMessageCount(0); return; }
      const { count, error } = await supabase.from("enquiry_messages").select("id", { count: "exact", head: true }).eq("sender_type", "admin").is("read_at", null);
      if (!error && mounted) setMessageCount(count || 0);
    };
    loadMessageCount();
    const refresh = () => loadMessageCount();
    window.addEventListener("focus", refresh);
    const interval = window.setInterval(loadMessageCount, 15000);
    const channel = user ? supabase.channel(`navbar-messages-${user.id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "enquiry_messages" }, (payload) => {
      if (payload.new?.sender_type === "admin") loadMessageCount();
    }).subscribe() : null;
    return () => { mounted = false; window.removeEventListener("focus", refresh); window.clearInterval(interval); if (channel) supabase.removeChannel(channel); };
  }, [user, profile?.is_active]);

  const submitSearch = (event) => {
    event.preventDefault();
    const query = searchQuery.trim();
    window.location.href = query ? `/shop?search=${encodeURIComponent(query)}` : "/shop";
  };

  return (
    <header className="navbar">
      <a href="/" className="brand">
        <BrandLogo className="brand-logo--store" />
        <span className="brand-text">
          LUXURY FURNITURE
          <small>MURANG'A</small>
        </span>
      </a>

      <nav className={menuOpen ? "nav-links active" : "nav-links"}>
        <a href="/" onClick={() => setMenuOpen(false)}>Home</a>
        <a href="/shop#collections" onClick={() => setMenuOpen(false)}>Collections</a>
        <a href="/shop" onClick={() => setMenuOpen(false)}>Shop</a>
        <a href="/about" onClick={() => setMenuOpen(false)}>About Us</a>
        <a href="/contact" onClick={() => setMenuOpen(false)}>Contact</a>
      </nav>

      <div className="nav-actions">
        <button className="icon-button" aria-label="Search" onClick={() => setSearchOpen((open) => !open)}>
          <Search size={19} />
        </button>
        {searchOpen && (
          <form className="nav-search-form" onSubmit={submitSearch}>
            <input
              autoFocus
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search furniture..."
              aria-label="Search furniture"
            />
            <button type="submit">Search</button>
          </form>
        )}
        <a href="/account" className="account-nav-link">Account</a>

        <a href="/wishlist" className="wishlist-nav-button" aria-label="Add to Wishlist"><Heart size={22} /><span className="nav-action-divider" /><span className="nav-action-label">Add to Wishlist</span><span className="wishlist-nav-count">{wishlistCount}</span></a>
        <a href="/cart" className="cart-button" aria-label="Add to Cart">
          <ShoppingBag size={22} /><span className="nav-action-divider" /><span className="nav-action-label">Add to Cart</span>
          <span className="cart-count">{cartCount}</span>
        </a>

        <a href="/messages" className="messages-button" aria-label="Customer messages">
          <MessageCircle size={21} /><span className="nav-action-divider" /><span className="nav-action-label">Messages</span>
          {messageCount > 0 && <span className="messages-count">{messageCount > 99 ? "99+" : messageCount}</span>}
        </a>

        <button
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation"
        >
          {menuOpen ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}

function Hero() {
  const { content } = useSiteContent();
  const home = content.home || {};
  return (
    <section className="hero" id="home">
      <div className="hero-content">
        <span className="eyebrow">
          <span className="gold-line" />
          {home.eyebrow || "THE ART OF LUXURY LIVING"}
        </span>

        <h1>{home.title || "Elevate Your Living Space."}</h1>

        <p>
          {home.description || "Discover exceptional furniture that transforms ordinary spaces into extraordinary experiences. Elegance, comfort and craftsmanship in every detail."}
        </p>

        <div className="hero-buttons">
          <a href="/shop" className="btn-gold">
            Explore Collection <ArrowUpRight size={18} />
          </a>

          <a href="/about" className="btn-outline">
            Discover Our Story
          </a>
        </div>

        <div className="hero-stats">
          <div>
            <strong>01.</strong>
            <span>Timeless Design</span>
          </div>
          <div>
            <strong>02.</strong>
            <span>Exceptional Comfort</span>
          </div>
          <div>
            <strong>03.</strong>
            <span>Premium Style</span>
          </div>
        </div>
      </div>

      <div className="hero-image">
        <img
          src={home.image_url || "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=1400"}
          alt="Elegant luxury living room"
        />

        <div className="hero-image-label">
          <span>THE SIGNATURE COLLECTION</span>
          <ArrowUpRight size={20} />
        </div>
      </div>

      <div className="hero-watermark">LUXURY</div>
    </section>
  );
}

function Categories() {
  const { content } = useSiteContent();
  const home = content.home || {};
  const categories = useStorefrontCategories();
  return (
    <section className="categories section" id="collections">
      <div className="section-heading">
        <div>
          <span className="eyebrow dark-eyebrow">
            CURATED FOR YOUR HOME
          </span>
          <h2>
            {home.featured_collection_text || (
              <>Explore Our <em>Collections</em></>
            )}
          </h2>
        </div>

        <a href="/shop" className="text-link">
          View All Collections
          <ArrowRight size={17} />
        </a>
      </div>

      {categories.length > 0 ? (
        <div className="category-grid">
          {categories.map((category, index) => (
            <a
              href={`/shop?category=${encodeURIComponent(category.name)}`}
              className="category-card"
              key={category.id}
            >
              {category.image && (
                <img src={category.image} alt={category.name} />
              )}

              <div className="category-overlay">
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h3>{category.name}</h3>
                <ArrowUpRight size={23} />
              </div>
            </a>
          ))}
        </div>
      ) : (
        <p>No furniture collections available yet.</p>
      )}

      {home.promo_title && (
        <div className="home-promo-note">
          <span className="eyebrow dark-eyebrow">FROM THE JOURNAL</span>
          <h3>{home.promo_title}</h3>
          <p>{home.promo_body}</p>
        </div>
      )}
    </section>
  );
}

function FeaturedProducts({ onAddToCart }) {
  const [products, setProducts] = useState([]);

  useEffect(() => {
    let mounted = true;
    getStorefrontProducts().then((data) => {
      if (mounted) setProducts(data.filter((product) => product.featured).slice(0, 4));
    }).catch(() => {
      if (mounted) setProducts([]);
    });
    return () => { mounted = false; };
  }, []);

  return (
    <section className="featured section" id="shop">
      <div className="section-heading">
        <div>
          <span className="eyebrow dark-eyebrow">HANDPICKED FOR YOU</span>
          <h2>Featured <em>Furniture</em></h2>
          <p className="section-description">
            Discover pieces that bring beauty, comfort and
            character into your home.
          </p>
        </div>

        <a href="/contact" className="text-link">
          Explore More <ArrowRight size={17} />
        </a>
      </div>

      {products.length ? <div className="product-grid">{products.map((product) => <ShopProductCard key={product.id} product={product} onAddToCart={onAddToCart} />)}</div> : <div className="shop-empty-state">
        <div className="empty-icon" aria-hidden="true">⌂</div>
        <h3>Our collection is being prepared</h3>
        <p>Our furniture collection will appear here once products are added to the catalogue.</p>
        <a href="/shop" className="btn-gold">Visit the Shop <ArrowUpRight size={18} /></a>
      </div>}
    </section>
  );
}

function About() {
  return (
    <section className="about-section" id="about">
      <div className="about-image">
        <img
          src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?w=1200"
          alt="Sophisticated contemporary interior"
        />
      </div>

      <div className="about-content">
        <span className="eyebrow">OUR PHILOSOPHY</span>
        <h2>
          Beautiful Spaces.
          <br />
          <em>Exceptional Living.</em>
        </h2>

        <p>
          We believe furniture is more than what fills a room.
          It expresses personality, creates comfort and brings
          your vision of home to life.
        </p>

        <a href="/contact" className="btn-gold">
          Discover More <ArrowUpRight size={18} />
        </a>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="footer" id="contact">
      <div className="footer-main">
        <div>
          <a href="/" className="brand footer-brand">
            <BrandLogo className="brand-logo--store" />
            <span className="brand-text">
              LUXURY FURNITURE
              <small>MURANG'A</small>
            </span>
          </a>
          <p>
            Bringing elegance, comfort and timeless style
            into your living spaces.
          </p>
        </div>

        <div className="footer-column">
          <h4>Explore</h4>
          <a href="/">Home</a>
          <a href="/shop">Shop Furniture</a>
          <a href="/wishlist">My Wishlist</a>
          <a href="/about">About Us</a>
        </div>

        <div className="footer-column">
          <h4>Customer Care</h4>
          <a href="/contact">Contact Us</a>
          <a href="/faq">Frequently Asked Questions</a>
          <a href="/cart">Shopping Bag</a>
          <a href="/checkout">Checkout</a>
        </div>

        <div className="footer-column">
          <h4>Policies & Information</h4>
          <a href="/shipping">Shipping & Delivery</a>
          <a href="/returns">Returns & Refunds</a>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms & Conditions</a>
        </div>

        <div className="footer-column">
          <h4>Follow Us</h4>
          <div className="social-links">
            <a
              href="https://www.facebook.com/profile.php?id=100091327534563"
              target="_blank"
              rel="noreferrer"
              aria-label="Visit our Facebook page"
              title="Facebook"
            >
              <span className="social-icon social-icon-facebook" aria-hidden="true">f</span>
            </a>
            <a
              href="https://www.tiktok.com/@www.peterluxury.com?_r=1&_t=ZS-9BtQBZK6Hkk"
              target="_blank"
              rel="noreferrer"
              aria-label="Visit our TikTok profile"
              title="TikTok"
            >
              <span className="social-icon social-icon-tiktok" aria-hidden="true">♪</span>
            </a>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© 2026 LUXURY FURNITURE MURANG'A.</span>
        <span>Designed for exceptional living.</span>
      </div>
    </footer>
  );
}

function WhatsAppFloat() {
  const message = encodeURIComponent("Hello Luxury Furniture Murang'a, I need assistance with your furniture collection.");
  return <a className="whatsapp-float" href={whatsappLink("Hello Luxury Furniture Murang'a, I need assistance with your furniture collection.")} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp">WhatsApp</a>;
}

function AppContent() {
  const { cartCount, addToCart } = useCart();
  const { wishlistCount } = useWishlist();
  const handleAddToCart = (product, quantity = 1) => {
    const result = addToCart(product, quantity);
    alert(result.message);
  };

  const isShopPage = window.location.pathname === "/shop";
  const isProductPage = window.location.pathname.startsWith("/product/");
  const isCartPage = window.location.pathname === "/cart";
  const isCheckoutPage = window.location.pathname === "/checkout";
  const isWishlistPage = window.location.pathname === "/wishlist";
  const isAboutPage = window.location.pathname === "/about";
  const isContactPage = window.location.pathname === "/contact";
  const isMessagesPage = window.location.pathname === "/messages";
  const isFaqPage = window.location.pathname === "/faq";
  const isShippingPage = window.location.pathname === "/shipping";
  const isReturnsPage = window.location.pathname === "/returns";
  const isPrivacyPage = window.location.pathname === "/privacy";
  const isTermsPage = window.location.pathname === "/terms";
  const isAccountPage = window.location.pathname === "/account";
  const isAdminLoginPage = window.location.pathname === "/admin/login";
  const isAdminProductsPage = window.location.pathname.startsWith("/admin/products");
  const isAdminCategoriesPage = window.location.pathname.startsWith("/admin/categories");
  const isAdminOrdersPage = window.location.pathname.startsWith("/admin/orders");
  const isAdminFinancePage = window.location.pathname.startsWith("/admin/finance");
  const isAdminInventoryPage = window.location.pathname.startsWith("/admin/inventory");
  const isAdminCustomersPage = window.location.pathname.startsWith("/admin/customers");
  const isAdminCommunicationsPage = window.location.pathname.startsWith("/admin/communications");
  const isAdminDeliveryPage = window.location.pathname.startsWith("/admin/delivery");
  const isAdminPromotionsPage = window.location.pathname.startsWith("/admin/promotions");
  const isAdminStaffPage = window.location.pathname.startsWith("/admin/staff");
  const isAdminContentPage = window.location.pathname.startsWith("/admin/content");
  const isAdminReviewsPage = window.location.pathname.startsWith("/admin/reviews");
  const isAdminPage = window.location.pathname === "/admin";

  if (isAdminLoginPage) return <AdminLogin />;
  if (isAdminProductsPage) return <AdminRoute permission="products"><AdminProducts /></AdminRoute>;
  if (isAdminCategoriesPage) return <AdminRoute permission="categories"><AdminCategories /></AdminRoute>;
  if (isAdminOrdersPage) return <AdminRoute permission="orders"><AdminOrders /></AdminRoute>;
  if (isAdminFinancePage) return <AdminRoute permission="finance"><AdminFinance /></AdminRoute>;
  if (isAdminInventoryPage) return <AdminRoute permission="inventory"><AdminInventory /></AdminRoute>;
  if (isAdminCustomersPage) return <AdminRoute permission="customers"><AdminCustomers /></AdminRoute>;
  if (isAdminCommunicationsPage) return <AdminRoute permission="communications"><AdminCommunications /></AdminRoute>;
  if (isAdminDeliveryPage) return <AdminRoute permission="delivery"><AdminDelivery /></AdminRoute>;
  if (isAdminPromotionsPage) return <AdminRoute permission="promotions"><AdminPromotions /></AdminRoute>;
  if (isAdminStaffPage) return <AdminRoute permission="staff"><AdminStaff /></AdminRoute>;
  if (isAdminContentPage) return <AdminContent />;
  if (isAdminReviewsPage) return <AdminRoute permission="reviews"><AdminReviews /></AdminRoute>;
  if (isAdminPage) return <AdminRoute><AdminDashboard /></AdminRoute>;

  return (
    <>
      <Navbar cartCount={cartCount} wishlistCount={wishlistCount} />
      <div className="page-transition" key={window.location.pathname}>
        {isShopPage ? <Shop onAddToCart={handleAddToCart} /> : isProductPage ? <ProductDetails onAddToCart={handleAddToCart} /> : isCartPage ? <Cart /> : isCheckoutPage ? <Checkout /> : isWishlistPage ? <Wishlist onAddToCart={handleAddToCart} /> : isAboutPage ? <CmsTextPage pageKey="about" fallback={<AboutPage />} /> : isContactPage ? <Contact /> : isMessagesPage ? <CustomerMessages /> : isFaqPage ? <CmsTextPage pageKey="faq" fallback={<FAQ />} /> : isShippingPage ? <CmsTextPage pageKey="shipping" fallback={<Shipping />} /> : isReturnsPage ? <CmsTextPage pageKey="returns" fallback={<Returns />} /> : isPrivacyPage ? <CmsTextPage pageKey="privacy" fallback={<Privacy />} /> : isTermsPage ? <CmsTextPage pageKey="terms" fallback={<Terms />} /> : isAccountPage ? <Account /> : <main><Hero /><Categories /><FeaturedProducts onAdd={handleAddToCart} /><About /></main>}
      </div>
      <WhatsAppFloat />
      <Footer />
    </>
  );
}

export default function App() {
  return <CartProvider><WishlistProvider><AppContent /></WishlistProvider></CartProvider>;
}
