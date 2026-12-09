import { useEffect, useMemo, useState } from "react";
import {
  BarChart3, Boxes, ChevronDown, CircleDollarSign, LayoutDashboard,
  LogOut, Menu, MessageSquare, Package, Settings, ShoppingBag,
  Tags, TrendingUp, Users, X, WalletCards, Warehouse, Truck, Megaphone, ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import "../styles/admin-dashboard.css";
import BrandLogo from "../components/BrandLogo";

const navigation = [
  { section: "OVERVIEW", label: "Dashboard", path: "/admin", icon: LayoutDashboard, end: true },
  { section: "OVERVIEW", label: "Analytics & Revenue", path: "/admin/finance", icon: BarChart3, permission: "finance" },
  { section: "STORE MANAGEMENT", label: "Products", path: "/admin/products", icon: Package, permission: "products" },
  { section: "STORE MANAGEMENT", label: "Categories", path: "/admin/categories", icon: Tags, permission: "categories" },
  { section: "STORE MANAGEMENT", label: "Inventory", path: "/admin/inventory", icon: Warehouse, permission: "inventory" },
  { section: "STORE MANAGEMENT", label: "Media Library", path: "/admin/media", icon: Package, permission: "products", available: false },
  { section: "STORE MANAGEMENT", label: "Discounts & Promotions", path: "/admin/promotions", icon: Megaphone, permission: "promotions" },
  { section: "SALES & CUSTOMERS", label: "Orders", path: "/admin/orders", icon: ShoppingBag, permission: "orders" },
  { section: "SALES & CUSTOMERS", label: "WhatsApp Orders", path: "/admin/orders?source=whatsapp", icon: MessageSquare, permission: "orders" },
  { section: "SALES & CUSTOMERS", label: "Customers & CRM", path: "/admin/customers", icon: Users, permission: "customers" },
  { section: "SALES & CUSTOMERS", label: "Enquiries", path: "/admin/communications", icon: MessageSquare, permission: "communications" },
  { section: "SALES & CUSTOMERS", label: "Delivery Management", path: "/admin/delivery", icon: Truck, permission: "delivery" },
  { section: "SALES & CUSTOMERS", label: "Reviews", path: "/admin/reviews", icon: ShieldCheck, permission: "reviews" },
  { section: "FINANCE", label: "Payments", path: "/admin/finance?tab=payments", icon: WalletCards, permission: "finance" },
  { section: "FINANCE", label: "Expenses", path: "/admin/finance?tab=expenses", icon: CircleDollarSign, permission: "finance" },
  { section: "FINANCE", label: "Profit & Loss", path: "/admin/finance?tab=profit-loss", icon: TrendingUp, permission: "finance", available: false },
  { section: "FINANCE", label: "Financial Reports", path: "/admin/finance?tab=reports", icon: BarChart3, permission: "finance", available: false },
  { section: "ADMINISTRATION", label: "Staff & Administrators", path: "/admin/staff", icon: ShieldCheck, permission: "staff" },
  { section: "ADMINISTRATION", label: "Content Management", path: "/admin/content", icon: Settings, permission: "content" },
  { section: "ADMINISTRATION", label: "Notifications", path: "/admin/notifications", icon: MessageSquare, permission: "staff", available: false },
  { section: "ADMINISTRATION", label: "Store Settings", path: "/admin/settings", icon: Settings, permission: "staff", available: false },
  { section: "ADMINISTRATION", label: "Security & Audit Logs", path: "/admin/security", icon: ShieldCheck, permission: "staff", available: false },
];

const periods = [
  ["today", "Today"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["12m", "Last 12 months"],
  ["custom", "Custom range"],
];

const paidStatuses = new Set(["paid", "completed", "succeeded", "success", "confirmed", "settled", "received"]);
const cancelledStatuses = new Set(["cancelled", "canceled", "refunded"]);

function AdminNavLink({ to, end, className, children, ...props }) {
  const isActive = end ? window.location.pathname === to : window.location.pathname.startsWith(to);
  return <a href={to} className={typeof className === "function" ? className({ isActive }) : className} {...props}>{children}</a>;
}

function startOfDay(date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function getDateRange(period, from, to) {
  const end = period === "custom" && to ? new Date(`${to}T23:59:59`) : new Date();
  let start = startOfDay(end);
  if (period === "7d") start.setDate(start.getDate() - 6);
  if (period === "30d") start.setDate(start.getDate() - 29);
  if (period === "12m") start.setFullYear(start.getFullYear() - 1);
  if (period === "custom" && from) start = startOfDay(new Date(`${from}T00:00:00`));
  return { start, end };
}

function inRange(value, range) {
  if (!value) return false;
  const date = new Date(value);
  return date >= range.start && date <= range.end;
}

function amountOf(payment) {
  return Number(payment.amount ?? payment.paid_amount ?? payment.total_amount ?? payment.value ?? 0) || 0;
}

function paymentIsRealized(payment) {
  const status = String(payment.status ?? payment.payment_status ?? "").toLowerCase();
  return paidStatuses.has(status) || (!status && Boolean(payment.paid_at));
}

function formatMoney(value) {
  return `KSh ${Math.round(value).toLocaleString("en-KE")}`;
}

async function readTable(table) {
  const { data, error } = await supabase
    .from(table)
    .select("*");

  if (error) {
    console.error(
      `[ADMIN DASHBOARD] Failed to load ${table}:`,
      error
    );
  }

  return {
    table,
    data: data || [],
    error,
  };
}

export default function AdminDashboard() {
  const { user, profile, logout, can } = useAuth();
  const [period, setPeriod] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState({ products: [], orders: [], payments: [], customers: [], enquiries: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError("");

      try {
        const tables = [
          "products",
          "orders",
          "payments",
          "profiles",
          "enquiries",
        ];

        const results = await Promise.all(
          tables.map(readTable)
        );

        if (!active) return;

        const failed = results.filter(
          (result) => result.error
        );

        setData({
          products: results[0].data,
          orders: results[1].data,
          payments: results[2].data,
          customers: results[3].data,
          enquiries: results[4].data,
        });

        if (failed.length > 0) {
          const details = failed.map(
            (item) =>
              `${item.table}: ${item.error.message}`
          );

          console.error(
            "[ADMIN DASHBOARD] Query failures:",
            failed
          );

          setError(
            "Dashboard database errors: " +
              details.join(" | ")
          );
        }
      } catch (err) {
        console.error(
          "[ADMIN DASHBOARD] Unexpected error:",
          err
        );

        if (active) {
          setError(err.message || "Unable to load dashboard.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();

    return () => { active = false; };
  }, []);

  const range = useMemo(() => getDateRange(period, fromDate, toDate), [period, fromDate, toDate]);
  const dashboard = useMemo(() => {
    const products = data.products.filter((item) => item.published !== false);
    const allOrders = data.orders.filter((item) => !cancelledStatuses.has(String(item.status || "").toLowerCase()));
    const orders = allOrders.filter((item) => inRange(item.created_at || item.order_date, range));
    const payments = data.payments.filter((item) => inRange(item.paid_at || item.created_at || item.payment_date, range) && paymentIsRealized(item));
    const revenue = payments.reduce((sum, item) => sum + amountOf(item), 0);
    const pendingOrders = orders.filter((item) => ["pending", "awaiting_confirmation", "processing"].includes(String(item.status || "").toLowerCase())).length;
    const completedOrders = orders.filter((item) => ["completed", "delivered", "fulfilled"].includes(String(item.status || "").toLowerCase())).length;
    const outstanding = allOrders.filter((item) => !["paid", "completed", "delivered", "fulfilled"].includes(String(item.payment_status || item.status || "").toLowerCase())).reduce((sum, item) => sum + Number(item.balance_due ?? item.outstanding_amount ?? 0), 0);
    const daily = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(range.end);
      day.setDate(day.getDate() - (6 - index));
      const label = day.toLocaleDateString("en-KE", { weekday: "short" });
      const value = payments.filter((item) => new Date(item.paid_at || item.created_at || item.payment_date).toDateString() === day.toDateString()).reduce((sum, item) => sum + amountOf(item), 0);
      return { label, value };
    });
    const maxDaily = Math.max(...daily.map((item) => item.value), 1);
    const orderStatuses = ["pending", "processing", "completed", "cancelled"].map((status) => ({ label: status, value: orders.filter((item) => String(item.status || "").toLowerCase() === status).length }));
    return { products: data.products.length, published: products.length, drafts: data.products.length - products.length, orders: orders.length, pendingOrders, completedOrders, customers: data.customers.length, enquiries: data.enquiries.filter((item) => inRange(item.created_at || item.createdAt, range)).length, revenue, outstanding, daily, maxDaily, orderStatuses };
  }, [data, range]);

  const handleLogout = async () => { try { await logout(); window.location.assign("/admin/login"); } catch (logoutError) { setError(logoutError.message); } };
  const cards = [
    ["Total products", dashboard.products, Boxes, "All catalogue records"],
    ["Published products", dashboard.published, Package, `${dashboard.drafts} drafts waiting`],
    ["Orders", dashboard.orders, ShoppingBag, `${dashboard.pendingOrders} need attention`],
    ["Customers", dashboard.customers, Users, "Unique customer records"],
    ["Realized revenue", formatMoney(dashboard.revenue), CircleDollarSign, "Confirmed payments only"],
    ["Outstanding", formatMoney(dashboard.outstanding), TrendingUp, "Balance still due"],
  ];

  return <div className="admin-layout">
    {sidebarOpen && <button className="admin-sidebar-overlay" onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />}
    <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`}>
      <div className="admin-sidebar-brand"><div className="admin-sidebar-logo"><BrandLogo className="brand-logo--admin-sidebar" /></div><div><h2>LUXURY FURNITURE</h2><span>MURANG&apos;A ADMIN</span></div><button className="admin-mobile-close" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar"><X size={20} /></button></div>
      <div className="admin-sidebar-section"><nav className="admin-navigation">{[...new Set(navigation.map((item) => item.section))].map((section) => <div className="admin-nav-group" key={section}><span className="admin-nav-heading">{section}</span>{navigation.filter((item) => item.section === section && (!item.permission || can(item.permission))).map((item) => { const Icon = item.icon; return item.available === false ? <div className="admin-nav-link disabled" key={item.path} title="This module is coming soon"><Icon size={18} /><span>{item.label}</span><small>SOON</small></div> : <AdminNavLink key={item.path} to={item.path} end={item.end} className={({ isActive }) => `admin-nav-link ${isActive ? "active" : ""}`} onClick={() => setSidebarOpen(false)}><Icon size={18} /><span>{item.label}</span></AdminNavLink>; })}</div>)}</nav></div>
      <div className="admin-sidebar-bottom"><div className="admin-security-label">◈ <span>Secure Administration</span></div><button className="admin-logout-button" onClick={handleLogout}><LogOut size={18} /> Sign Out</button></div>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar"><button className="admin-mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={22} /></button><span className="admin-topbar-label">LUXURY FURNITURE / ADMIN</span><div className="admin-profile"><div className="admin-profile-avatar">{(profile?.full_name || user?.email || "A").charAt(0).toUpperCase()}</div><div className="admin-profile-info"><strong>{profile?.full_name || "Administrator"}</strong><span>{profile?.role || "User"}</span></div></div></header>
      <section className="admin-dashboard-content">
        <div className="admin-welcome"><div><span className="admin-eyebrow">ADMINISTRATION OVERVIEW</span><h1>Dashboard</h1><p>Welcome back, {profile?.full_name || "Administrator"}. Here&apos;s your store overview.</p></div><div className="admin-date"><BarChart3 size={17} /> Performance overview</div></div>
        <div className="admin-filter-bar"><div><span>REPORTING PERIOD</span><div className="admin-period-buttons">{periods.map(([value, label]) => <button type="button" key={value} className={period === value ? "active" : ""} onClick={() => setPeriod(value)}>{label}</button>)}</div></div>{period === "custom" && <div className="admin-date-inputs"><label>From<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label><label>To<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label></div>}<ChevronDown size={16} className="admin-filter-chevron" /></div>
        {error && <div className="admin-dashboard-error" role="alert">{error}</div>}
        <div className="admin-stats-grid">{cards.map(([label, value, Icon, description]) => <article className="admin-stat-card" key={label}><div className="admin-stat-top"><span>{label}</span><div className="admin-stat-icon"><Icon size={20} /></div></div><strong className="admin-stat-value">{loading ? "..." : value}</strong><span className="admin-stat-description">{description}</span></article>)}</div>
        <div className="admin-chart-grid"><section className="admin-chart-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">CONFIRMED PAYMENTS</span><h2>Revenue trend</h2></div><span className="admin-chart-total">{formatMoney(dashboard.revenue)}</span></div><div className="admin-bar-chart">{dashboard.daily.map((item) => <div className="admin-bar-column" key={item.label}><div className="admin-bar-value">{item.value ? Math.round(item.value / 1000) + "k" : ""}</div><div className="admin-bar-track"><i style={{ height: `${Math.max(4, item.value / dashboard.maxDaily * 100)}%` }} /></div><span>{item.label}</span></div>)}</div><small className="admin-chart-note">Revenue is calculated from recorded paid, settled or confirmed payment entries only.</small></section><section className="admin-chart-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">ORDER PIPELINE</span><h2>Orders by status</h2></div></div><div className="admin-status-list">{dashboard.orderStatuses.map((item) => <div key={item.label}><span><i className={`status-dot ${item.label}`} />{item.label}</span><strong>{item.value}</strong><div><i style={{ width: `${dashboard.orders ? item.value / dashboard.orders * 100 : 0}%` }} /></div></div>)}</div></section></div>
        <section className="admin-overview-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">STORE MANAGEMENT</span><h2>Your Furniture Store</h2></div></div><p>Manage your catalogue, product photographs, customer orders and enquiries from one central location.</p><div className="admin-quick-actions"><AdminNavLink to="/admin/products"><Package size={19} /><span>Manage Products</span></AdminNavLink><AdminNavLink to="/admin/categories"><Tags size={19} /><span>Manage Categories</span></AdminNavLink><AdminNavLink to="/admin/orders"><ShoppingBag size={19} /><span>View Orders</span></AdminNavLink><AdminNavLink to="/admin/enquiries"><MessageSquare size={19} /><span>Customer Enquiries</span></AdminNavLink></div></section>
        <footer className="admin-dashboard-footer"><span>LUXURY FURNITURE MURANG&apos;A</span><span>ADMINISTRATION PANEL</span></footer>
      </section>
    </main>
  </div>;
}
