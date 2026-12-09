import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Edit3, MessageCircle, Plus, RotateCcw, Save, ShoppingBag, Trash2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { confirmOrderInventory, restoreOrderInventory } from "../services/inventoryService";
import {
  createPaymentRequestId,
  recordManualPayment,
} from "../services/manualPaymentService";
import "../styles/admin-orders.css";

const statuses = ["pending", "confirmed", "processing", "ready_for_delivery", "shipped", "delivered", "cancelled"];
const paymentStatuses = ["unpaid", "deposit_paid", "partially_paid", "fully_paid", "refunded"];
const emptyOrder = { sales_channel: "whatsapp", customer_name: "", customer_phone: "", customer_email: "", delivery_county: "", delivery_town: "", delivery_address: "", status: "pending", payment_status: "unpaid", payment_method: "", subtotal: "", deposit_amount: "", notes: "", items: [{ product_id: "", name: "", quantity: 1, agreed_price: "" }] };
const label = (value) => String(value || "").replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
const money = (value) => `KSh ${Math.round(Number(value) || 0).toLocaleString("en-KE")}`;
const orderIdFromPath = () => { const parts = window.location.pathname.split("/").filter(Boolean); return parts[1] === "orders" && parts[2] && parts[2] !== "new" ? parts[2] : null; };
const go = (path) => window.location.assign(path);

export default function AdminOrders() {
  const isEditor = window.location.pathname.endsWith("/new") || Boolean(orderIdFromPath());
  return isEditor ? <OrderEditor orderId={orderIdFromPath()} /> : <OrderList />;
}

function OrderList() {
  const [orders, setOrders] = useState([]); const [filter, setFilter] = useState("all"); const [search, setSearch] = useState(""); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [processingPayment, setProcessingPayment] = useState(null);
  const paymentRequests = useRef(new Map());
  const paymentBusy = useRef(false);
  const load = async () => { setLoading(true); const { data, error: queryError } = await supabase.from("orders").select("*").order("created_at", { ascending: false }); if (queryError) setError(queryError.message); else setOrders(data || []); setLoading(false); };
  useEffect(() => { load(); }, []);
  const filtered = useMemo(() => orders.filter((order) => { const query = search.toLowerCase().trim(); const matches = !query || [order.order_number, order.customer_name, order.customer_phone].some((value) => String(value || "").toLowerCase().includes(query)); return (filter === "all" || order.status === filter) && matches; }), [orders, filter, search]);
  const updateStatus = async (order, status) => { setError(""); const { error: updateError } = await supabase.from("orders").update({ status }).eq("id", order.id); if (updateError) { setError(updateError.message); return; } try { if (status === "confirmed") await confirmOrderInventory(order.id); if (status === "cancelled") await restoreOrderInventory(order.id); setOrders((current) => current.map((item) => item.id === order.id ? { ...item, status } : item)); } catch (inventoryError) { await supabase.from("orders").update({ status: order.status }).eq("id", order.id); setError(inventoryError.message || "The status change could not be applied because inventory could not be updated."); } };
  const deleteOrder = async (order) => {
    const hasDeposit = Number(order.deposit_amount || 0) > 0 || ["deposit_paid", "partially_paid", "fully_paid"].includes(order.payment_status);
    if (!["pending", "cancelled"].includes(order.status) || hasDeposit) {
      setError("Only pending or cancelled orders without recorded payments can be deleted.");
      return;
    }
    if (!window.confirm(`Delete ${order.order_number || "this order"}? This cannot be undone.`)) return;
    setError("");
    const { error: deleteError } = await supabase.from("orders").delete().eq("id", order.id);
    if (deleteError) setError(deleteError.message);
    else setOrders((current) => current.filter((item) => item.id !== order.id));
  };
  const toggleCashPayment = async (order) => {
    if (paymentBusy.current) return;
    setError("");
    const outstanding = Number(order.balance_due);
    if (order.balance_due == null || !Number.isFinite(outstanding)) {
      setError("Order balance must be reconciled before payment.");
      return;
    }
    if (outstanding <= 0) {
      setError("This order has no outstanding balance.");
      return;
    }
    if (order.status === "cancelled") {
      setError("Cannot pay a cancelled order.");
      return;
    }

    let request = paymentRequests.current.get(order.id);
    if (!request) {
      const enteredAmount = window.prompt(`Outstanding balance: ${money(outstanding)}\nEnter the cash amount actually received:`, String(outstanding));
      if (enteredAmount === null) return;
      const amount = Number(enteredAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        setError("Enter a valid payment amount.");
        return;
      }
      if (amount > outstanding) {
        setError("Payment exceeds the outstanding balance.");
        return;
      }
      if (!window.confirm(`Confirm receipt of ${money(amount)} in cash?`)) return;
      request = { requestId: createPaymentRequestId(), amount };
      paymentRequests.current.set(order.id, request);
    } else if (!window.confirm(`Retry the previous payment of ${money(request.amount)}?`)) {
      return;
    }

    paymentBusy.current = true;
    setProcessingPayment(order.id);
    try {
      await recordManualPayment({
        orderId: order.id,
        amount: request.amount,
        method: "cash",
        notes: "Cash payment confirmed by administrator.",
        requestId: request.requestId,
      });
      paymentRequests.current.delete(order.id);
      await load();
    } catch (paymentError) {
      setError(paymentError.message || "Unable to record payment.");
    } finally {
      paymentBusy.current = false;
      setProcessingPayment(null);
    }
  };  return <div className="admin-order-page"><header className="admin-order-header"><div><a className="admin-order-back" href="/admin">ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â Dashboard</a><span className="admin-eyebrow">SALES MANAGEMENT</span><h1>Orders</h1><p>Manage website checkouts and manually registered WhatsApp orders in one pipeline.</p></div><button className="admin-order-primary" onClick={() => go("/admin/orders/new")}><Plus size={17} /> Register WhatsApp Order</button></header><div className="admin-order-toolbar"><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer, phone or order number..." /><select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter orders"><option value="all">All statuses</option>{statuses.map((status) => <option value={status} key={status}>{label(status)}</option>)}</select></div>{error && <div className="admin-dashboard-error" role="alert">{error}</div>}<section className="admin-order-card">{loading ? <div className="admin-order-empty">Loading orders...</div> : filtered.length === 0 ? <div className="admin-order-empty"><ShoppingBag size={34} /><h2>No orders found</h2><p>Website checkouts and WhatsApp orders will appear here.</p></div> : <div className="admin-order-table-wrap"><table className="admin-order-table"><thead><tr><th>Order</th><th>Customer</th><th>Channel</th><th>Total</th><th>Payment</th><th>Status</th><th /></tr></thead><tbody>{filtered.map((order) => { const channel = order.sales_channel || order.source || "manual"; return <tr key={order.id}><td><strong>{order.order_number || `#${String(order.id).slice(0, 8)}`}</strong><small>{new Date(order.created_at || Date.now()).toLocaleDateString("en-KE")}</small></td><td><strong>{order.customer_name || "Unnamed customer"}</strong><small>{order.customer_phone || "No phone recorded"}</small></td><td><span className={`admin-order-channel ${channel === "whatsapp" ? "whatsapp" : channel === "manual" ? "manual" : "website"}`}>{channel === "whatsapp" ? <MessageCircle size={13} /> : <ShoppingBag size={13} />}{label(channel)}</span></td><td>{money(order.total_amount ?? order.subtotal)}</td><td><span className={`admin-payment-pill ${order.payment_status}`}>{label(order.payment_status || "unpaid")}</span><small>{order.balance_due ? `${money(order.balance_due)} due` : ""}</small></td><td><select className={`admin-status-select ${order.status}`} value={order.status || "pending"} onChange={(event) => updateStatus(order, event.target.value)}>{statuses.map((status) => <option value={status} key={status}>{label(status)}</option>)}</select></td><td><div className="admin-order-actions"><button onClick={() => go(`/admin/orders/${order.id}/edit`)} aria-label="Edit order"><Edit3 size={15} /></button><button type="button" onClick={() => toggleCashPayment(order)} disabled={processingPayment !== null || order.status === "cancelled" || order.balance_due == null || Number(order.balance_due) <= 0} title="Record cash payment" aria-label="Record cash payment"><CheckCircle2 size={15} /></button><button type="button" className="delete-action" onClick={() => deleteOrder(order)}><Trash2 /></button></div></td></tr>; })}</tbody></table></div>}</section></div>;
}

function OrderEditor({ orderId }) {
  const [order, setOrder] = useState(emptyOrder); const [products, setProducts] = useState([]); const [loading, setLoading] = useState(Boolean(orderId)); const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  useEffect(() => { supabase.from("products").select("id,name,sku,price").order("name").then(({ data }) => setProducts(data || [])); if (orderId) supabase.from("orders").select("*").eq("id", orderId).maybeSingle().then(({ data, error: queryError }) => { if (queryError || !data) setError(queryError?.message || "Order not found."); else setOrder({ ...emptyOrder, ...data, sales_channel: data.sales_channel || data.source || "manual", items: Array.isArray(data.items) && data.items.length ? data.items : emptyOrder.items }); setLoading(false); }); }, [orderId]);
  const update = (field, value) => setOrder((current) => ({ ...current, [field]: value })); const updateItem = (index, field, value) => update("items", order.items.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item)); const addItem = () => update("items", [...order.items, { product_id: "", name: "", quantity: 1, agreed_price: "" }]); const removeItem = (index) => update("items", order.items.filter((_, itemIndex) => itemIndex !== index));
  const selectProduct = (index, id) => { const product = products.find((item) => String(item.id) === String(id)); updateItem(index, "product_id", id); if (product) { updateItem(index, "name", product.name); updateItem(index, "agreed_price", product.price ?? ""); } };
  const calculatedTotal = order.items.reduce((sum, item) => sum + (Number(item.agreed_price) || 0) * (Number(item.quantity) || 0), 0);
  const save = async (event) => { event.preventDefault(); setSaving(true); setError(""); try { const total = Number(order.subtotal) || calculatedTotal; const payload = { sales_channel: order.sales_channel, customer_name: order.customer_name.trim(), customer_phone: order.customer_phone.trim(), customer_email: order.customer_email.trim() || null, delivery_county: order.delivery_county.trim(), delivery_town: order.delivery_town.trim(), delivery_address: order.delivery_address.trim(), status: order.status, payment_method: order.payment_method || null, subtotal: total, total_amount: total, notes: order.notes.trim(), items: order.items }; const result = orderId ? await supabase.from("orders").update(payload).eq("id", orderId).select("id").single() : await supabase.from("orders").insert(payload).select("id").single(); if (result.error) throw result.error; if (order.status === "confirmed") await confirmOrderInventory(result.data.id); if (order.status === "cancelled") await restoreOrderInventory(result.data.id); go("/admin/orders"); } catch (saveError) { setError(saveError.message || "Unable to save order."); } finally { setSaving(false); } };
  if (loading) return <div className="admin-order-page"><div className="admin-order-empty">Loading order...</div></div>;
  return <div className="admin-order-page"><header className="admin-order-header"><div><button className="admin-order-back" onClick={() => go("/admin/orders")}>ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â Orders</button><span className="admin-eyebrow">SALES MANAGEMENT</span><h1>{orderId ? "Edit order" : "Register order"}</h1><p>Record confirmed customer information and payment details only.</p></div><button className="admin-order-secondary" onClick={() => go("/admin/orders")}>Cancel</button></header>{error && <div className="admin-dashboard-error" role="alert">{error}</div>}<form className="admin-order-form" onSubmit={save}><section className="admin-order-card"><span className="admin-eyebrow">ORDER CHANNEL</span><h2>Order source and status</h2><div className="admin-order-radio-row"><label className={order.sales_channel === "website" ? "selected" : ""}><input type="radio" checked={order.sales_channel === "website"} onChange={() => update("sales_channel", "website")} /> Website checkout</label><label className={order.sales_channel === "whatsapp" ? "selected" : ""}><input type="radio" checked={order.sales_channel === "whatsapp"} onChange={() => update("sales_channel", "whatsapp")} /> WhatsApp order</label><label className={order.sales_channel === "manual" ? "selected" : ""}><input type="radio" checked={order.sales_channel === "manual"} onChange={() => update("sales_channel", "manual")} /> Manual / in-store</label></div><div className="admin-order-form-grid"><label>Order status<select value={order.status} onChange={(event) => update("status", event.target.value)}>{statuses.map((status) => <option value={status} key={status}>{label(status)}</option>)}</select></label><label>Payment status<input value={label(order.payment_status || "unpaid")} readOnly /></label><label>Payment method<input value={order.payment_method} onChange={(event) => update("payment_method", event.target.value)} placeholder="M-Pesa, cash, card..." /></label></div></section><section className="admin-order-card"><span className="admin-eyebrow">CUSTOMER & DELIVERY</span><h2>Customer details</h2><div className="admin-order-form-grid"><label>Customer name<input required value={order.customer_name} onChange={(event) => update("customer_name", event.target.value)} /></label><label>Phone number<input required value={order.customer_phone} onChange={(event) => update("customer_phone", event.target.value)} /></label><label>Email address<input type="email" value={order.customer_email} onChange={(event) => update("customer_email", event.target.value)} /></label><label>County<input value={order.delivery_county} onChange={(event) => update("delivery_county", event.target.value)} /></label><label>Town / area<input value={order.delivery_town} onChange={(event) => update("delivery_town", event.target.value)} /></label><label className="full">Delivery address<textarea rows="3" value={order.delivery_address} onChange={(event) => update("delivery_address", event.target.value)} /></label><label className="full">WhatsApp conversation / delivery notes<textarea rows="4" value={order.notes} onChange={(event) => update("notes", event.target.value)} placeholder="Record relevant WhatsApp notes or custom requirements." /></label></div></section><section className="admin-order-card"><div className="admin-order-card-head"><div><span className="admin-eyebrow">ORDER ITEMS</span><h2>Furniture requested</h2></div><button type="button" className="admin-order-secondary" onClick={addItem}><Plus size={15} /> Add item</button></div><div className="admin-order-items">{order.items.map((item, index) => <div className="admin-order-item-row" key={index}><select value={item.product_id || ""} onChange={(event) => selectProduct(index, event.target.value)}><option value="">Select existing product (optional)</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}{product.sku ? ` ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· ${product.sku}` : ""}</option>)}</select><input required value={item.name} onChange={(event) => updateItem(index, "name", event.target.value)} placeholder="Furniture name" /><input type="number" min="1" required value={item.quantity} onChange={(event) => updateItem(index, "quantity", event.target.value)} placeholder="Qty" /><input type="number" min="0" required value={item.agreed_price} onChange={(event) => updateItem(index, "agreed_price", event.target.value)} placeholder="Agreed KES" />{order.items.length > 1 && <button type="button" onClick={() => removeItem(index)} aria-label="Remove item"><Trash2 size={15} /></button>}</div>)}</div><div className="admin-order-total-row"><span>Total order value</span><strong>{money(Number(order.subtotal) || calculatedTotal)}</strong></div></section><section className="admin-order-card"><span className="admin-eyebrow">PAYMENT RECORD</span><h2>Deposits and balance</h2><div className="admin-order-form-grid"><label>Order subtotal / total in KES<input type="number" min="0" value={order.subtotal} onChange={(event) => update("subtotal", event.target.value)} placeholder={String(calculatedTotal)} /></label><label>Confirmed deposits in KES<input type="number" value={order.deposit_amount ?? 0} readOnly /></label><label>Outstanding balance in KES<input type="number" value={order.balance_due ?? (Number(order.subtotal) || calculatedTotal)} readOnly /></label></div><p className="admin-order-note">Payment status, confirmed deposits and outstanding balances are managed automatically by the secure payment ledger. Record received payments through the Finance Dashboard or the order list.</p></section><div className="admin-order-save"><button className="admin-order-primary" disabled={saving}><Save size={16} /> {saving ? "Saving..." : orderId ? "Save changes" : "Register order"}</button></div></form></div>;
}

