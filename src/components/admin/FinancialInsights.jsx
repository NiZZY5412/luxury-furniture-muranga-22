import { useMemo } from "react";

const money = (value) => `KSh ${Math.round(Number(value) || 0).toLocaleString("en-KE")}`;
const paid = (payment) => String(payment.status || "").toLowerCase() === "paid";
const refunded = (payment) => String(payment.status || "").toLowerCase() === "refunded";
const dateValue = (item) => item.paid_at || item.payment_date || item.created_at;

function BarGroup({ items }) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return <div className="finance-chart-bars">{items.map((item) => <div className="finance-chart-bar-item" key={item.label}><div className="finance-chart-bar-value">{money(item.value)}</div><div className="finance-chart-bar-track"><i style={{ height: `${Math.max(4, item.value / max * 100)}%` }} /></div><span>{item.label}</span></div>)}</div>;
}

export default function FinancialInsights({ payments, orders, expenses, metric }) {
  const insights = useMemo(() => {
    const verified = payments.filter(paid);
    const orderMap = Object.fromEntries(orders.map((order) => [order.id, order]));
    const channel = ["website", "whatsapp"].map((source) => ({ label: source === "website" ? "Website" : "WhatsApp", value: verified.filter((payment) => orderMap[payment.order_id]?.source === source).reduce((sum, payment) => sum + Number(payment.amount || 0), 0) }));
    const methods = ["mpesa", "cash", "bank_transfer", "card"].map((method) => ({ label: method.replaceAll("_", " "), value: verified.filter((payment) => payment.method === method).reduce((sum, payment) => sum + Number(payment.amount || 0), 0) }));
    const today = new Date();
    const days = Array.from({ length: 7 }, (_, index) => { const date = new Date(today); date.setHours(0, 0, 0, 0); date.setDate(today.getDate() - (6 - index)); const next = new Date(date); next.setDate(date.getDate() + 1); return { label: date.toLocaleDateString("en-KE", { weekday: "short" }), value: verified.filter((payment) => { const timestamp = dateValue(payment) ? new Date(dateValue(payment)) : null; return timestamp && timestamp >= date && timestamp < next; }).reduce((sum, payment) => sum + Number(payment.amount || 0), 0) }; });
    return { channel, methods, days, outstanding: orders.filter((order) => order.status !== "cancelled").reduce((sum, order) => sum + Number(order.balance_due || order.outstanding_amount || 0), 0), refunds: payments.filter(refunded).reduce((sum, payment) => sum + Number(payment.amount || 0), 0), expenses: expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0) };
  }, [payments, orders, expenses]);
  return <section className="admin-finance-insights"><div className="admin-finance-insight-grid"><article className="admin-finance-card"><span className="admin-eyebrow">REVENUE PERIODS</span><h2>Verified revenue summary</h2><div className="finance-reconciliation"><p><span>Today</span><strong>{money(metric.today)}</strong></p><p><span>Last 7 days</span><strong>{money(metric.week)}</strong></p><p><span>This month</span><strong>{money(metric.month)}</strong></p><p><span>This year</span><strong>{money(metric.year)}</strong></p></div></article><article className="admin-finance-card"><span className="admin-eyebrow">LAST 7 DAYS</span><h2>Verified revenue trend</h2><BarGroup items={insights.days} /></article><article className="admin-finance-card"><span className="admin-eyebrow">SALES CHANNELS</span><h2>Website vs WhatsApp</h2><BarGroup items={insights.channel} /></article><article className="admin-finance-card"><span className="admin-eyebrow">PAYMENT PERFORMANCE</span><h2>Collected by method</h2><BarGroup items={insights.methods} /></article><article className="admin-finance-card"><span className="admin-eyebrow">RECONCILIATION</span><h2>Balances and adjustments</h2><div className="finance-reconciliation"><p><span>Outstanding balances</span><strong>{money(insights.outstanding)}</strong></p><p><span>Refunded payments</span><strong>{money(insights.refunds)}</strong></p><p><span>Recorded expenses</span><strong>{money(insights.expenses)}</strong></p></div><small className="admin-finance-note">Revenue charts use only verified payments with status “paid”.</small></article></div></section>;
}
