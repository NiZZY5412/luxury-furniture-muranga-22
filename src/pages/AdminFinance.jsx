import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, Edit3, FileText, Plus, Save, Trash2, Wallet } from "lucide-react";
import { supabase } from "../lib/supabase";
import FinancialInsights from "../components/admin/FinancialInsights";
import {
  createPaymentRequestId,
  recordManualPayment,
} from "../services/manualPaymentService";
import "../styles/admin-finance.css";

const methods = ["mpesa", "bank_transfer", "cash", "card"];
const expenseTypes = ["procurement", "transportation", "delivery", "packaging", "marketing", "operations", "other"];
const blankPayment = { order_id: "", customer_name: "", transaction_reference: "", amount: "", method: "cash", payment_date: new Date().toISOString().slice(0, 10), status: "paid", notes: "" };
const blankExpense = { category: "procurement", description: "", amount: "", expense_date: new Date().toISOString().slice(0, 10), reference: "", notes: "" };
const money = (value) => `KSh ${Math.round(Number(value) || 0).toLocaleString("en-KE")}`;
const dateValue = (item) => item.paid_at || item.payment_date || item.created_at || item.expense_date;
const paid = (item) => String(item.status || "").toLowerCase() === "paid";
const refunded = (item) => String(item.status || "").toLowerCase() === "refunded";
const inRange = (date, start) => date && new Date(date) >= start;
const csvEscape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;

export default function AdminFinance() {
  const [tab, setTab] = useState(() => {
    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    return ["overview", "payments", "expenses"].includes(requestedTab)
      ? requestedTab
      : "overview";
  }); const [payments, setPayments] = useState([]); const [expenses, setExpenses] = useState([]); const [orders, setOrders] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [showPayment, setShowPayment] = useState(false); const [showExpense, setShowExpense] = useState(false);
  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.all([
        supabase.from("payments")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase.from("expenses")
          .select("*")
          .order("expense_date", { ascending: false }),

        supabase.from("orders")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);

      const [paymentResult, expenseResult, orderResult] = results;

      setPayments(paymentResult.data || []);
      setExpenses(expenseResult.data || []);
      setOrders(orderResult.data || []);

      const failures = results
        .map((result, index) => ({
          name: ["payments", "expenses", "orders"][index],
          error: result.error,
        }))
        .filter((result) => result.error);

      if (failures.length) {
        setError(
          failures
            .map((result) => `${result.name}: ${result.error.message}`)
            .join(" | ")
        );
      }
    } catch (loadError) {
      console.error("Unable to load financial data:", loadError);
      setError(loadError.message || "Unable to load financial data.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);
  const now = new Date(); const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()); const startWeek = new Date(startToday); startWeek.setDate(startWeek.getDate() - 6); const startMonth = new Date(now.getFullYear(), now.getMonth(), 1); const startYear = new Date(now.getFullYear(), 0, 1);
  const metric = useMemo(() => { const realized = payments.filter(paid); const refundTotal = payments.filter(refunded).reduce((sum, item) => sum + Number(item.amount || item.paid_amount || 0), 0); const collected = Math.max(0, realized.reduce((sum, item) => sum + Number(item.amount || item.paid_amount || 0), 0) - refundTotal); const sumSince = (start) => Math.max(0, realized.filter((item) => inRange(dateValue(item), start)).reduce((sum, item) => sum + Number(item.amount || item.paid_amount || 0), 0) - payments.filter((item) => refunded(item) && inRange(dateValue(item), start)).reduce((sum, item) => sum + Number(item.amount || item.paid_amount || 0), 0)); const expensesTotal = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0); const grossSales = orders.filter((item) => ["confirmed", "processing", "ready_for_delivery", "shipped", "delivered"].includes(item.status)).reduce((sum, item) => sum + Number(item.total_amount || item.subtotal || 0), 0); const outstanding = orders.filter((item) => item.status !== "cancelled").reduce((sum, item) => sum + Number(item.balance_due || item.outstanding_amount || 0), 0); const cogs = orders.filter((item) => item.status !== "cancelled").flatMap((order) => Array.isArray(order.items) ? order.items : []).reduce((sum, line) => sum + (Number(line.cost_price || 0) * Number(line.quantity || 0)), 0); return { collected, refundTotal, today: sumSince(startToday), week: sumSince(startWeek), month: sumSince(startMonth), year: sumSince(startYear), expensesTotal, grossSales, outstanding, cogs, grossProfit: grossSales - cogs, netProfit: collected - cogs - expensesTotal }; }, [payments, expenses, orders]);
  const channelStats = useMemo(() => {
    const channels = ["website", "whatsapp", "manual"];

    return channels.map((channel) => {
      const channelOrders = orders.filter(
        (order) => (order.sales_channel || order.source || "manual") === channel
      );
      const orderIds = new Set(channelOrders.map((order) => order.id));
      const channelPayments = payments.filter(
        (payment) => paid(payment) && orderIds.has(payment.order_id)
      );
      const collected = channelPayments.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      );
      const outstanding = channelOrders.reduce(
        (sum, order) => sum + Math.max(0, Number(order.balance_due || 0)),
        0
      );

      return { channel, orderCount: channelOrders.length, collected, outstanding };
    });
  }, [orders, payments]);  const exportReport = () => { const rows = [["Type", "Date", "Reference", "Customer / Description", "Method / Category", "Amount"], ...payments.map((item) => ["Payment", dateValue(item), item.transaction_reference, item.customer_name || item.order_id, item.method, item.amount]), ...expenses.map((item) => ["Expense", item.expense_date, item.reference, item.description, item.category, item.amount])]; const blob = new Blob([rows.map((row) => row.map(csvEscape).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `luxury-furniture-financial-report-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(url); };
  return <div className="admin-finance-page"><header className="admin-finance-header"><div><a className="admin-finance-back" href="/admin">Back to Dashboard</a><span className="admin-eyebrow">FINANCIAL CONTROL</span><h1>Revenue & Finance</h1><p>Track collected money, sales, outstanding balances, costs and business expenses.</p></div><div className="admin-finance-header-actions"><button className="admin-finance-secondary" onClick={() => window.print()}><FileText size={16} /> Print / PDF</button><button className="admin-finance-primary" onClick={exportReport}><Download size={16} /> Export CSV</button></div></header>{error && <div className="admin-dashboard-error" role="alert">{error}</div>}<nav className="admin-finance-tabs"><button className={tab === "overview" ? "active" : ""} onClick={() => setTab("overview")}>Overview</button><button className={tab === "payments" ? "active" : ""} onClick={() => setTab("payments")}>Payments</button><button className={tab === "expenses" ? "active" : ""} onClick={() => setTab("expenses")}>Expenses</button></nav>{tab === "overview" && <><Overview metric={metric} loading={loading} payments={payments} expenses={expenses} channelStats={channelStats} /><FinancialInsights payments={payments} orders={orders} expenses={expenses} metric={metric} /></>}{tab === "payments" && <Payments payments={payments} orders={orders} setPayments={setPayments} show={showPayment} setShow={setShowPayment} />}{tab === "expenses" && <Expenses expenses={expenses} setExpenses={setExpenses} show={showExpense} setShow={setShowExpense} />}</div>;
}

function Overview({ metric, loading, payments, expenses, channelStats }) { const paymentByMethod = methods.map((method) => ({ method, amount: payments.filter((item) => paid(item) && item.method === method).reduce((sum, item) => sum + Number(item.amount || 0), 0) })); return <><div className="admin-finance-stat-grid">{[["Collected revenue", metric.collected, Wallet, "Recorded successful payments"], ["Today", metric.today, ArrowUpRight, "Payments received today"], ["This week", metric.week, ArrowUpRight, "Last 7 days"], ["This month", metric.month, ArrowUpRight, "Current calendar month"], ["Outstanding", metric.outstanding, ArrowDownLeft, "Customers still owe"], ["Expenses", metric.expensesTotal, ArrowDownLeft, "Recorded business costs"]].map(([title, value, Icon, note]) => <article className="admin-finance-stat" key={title}><div><span>{title}</span><Icon size={18} /></div><strong>{loading ? "..." : money(value)}</strong><small>{note}</small></article>)}</div><div className="admin-finance-profit-grid"><section className="admin-finance-card"><span className="admin-eyebrow">PROFIT & LOSS</span><h2>Business performance</h2><div className="admin-finance-lines"><p><span>Gross sales</span><strong>{money(metric.grossSales)}</strong></p><p><span>Collected revenue</span><strong>{money(metric.collected)}</strong></p><p><span>Cost of goods sold</span><strong>{money(metric.cogs)}</strong></p><p><span>Operating expenses</span><strong>{money(metric.expensesTotal)}</strong></p><p className="total"><span>Estimated net profit</span><strong>{money(metric.netProfit)}</strong></p></div><small className="admin-finance-note">COGS uses product cost prices where they have been recorded. Missing cost prices are treated as zero and are not invented.</small></section><section className="admin-finance-card"><span className="admin-eyebrow">PAYMENT CHANNELS</span><h2>Collected by method</h2><div className="admin-finance-methods">{paymentByMethod.map((item) => <p key={item.method}><span>{item.method.replace("_", " ")}</span><strong>{money(item.amount)}</strong><i><b style={{ width: `${metric.collected ? item.amount / metric.collected * 100 : 0}%` }} /></i></p>)}</div></section></div><section className="admin-finance-card admin-report-card">
  <span className="admin-eyebrow">SALES PERFORMANCE</span>
  <h2>Revenue by sales channel</h2>
  <div className="admin-finance-table-wrap">
    <table className="admin-finance-table">
      <thead><tr><th>Sales channel</th><th>Orders</th><th>Collected</th><th>Outstanding</th></tr></thead>
  <tbody>{channelStats.map((item) => <tr key={item.channel}><td>
    <strong>
      {(item.channel || "Other")
        .replace(/_/g, " ")
        .replace(/\b\w/g, (character) => character.toUpperCase())}
    </strong>
  </td><td>{item.orderCount}</td><td>{money(item.collected)}</td><td>{money(item.outstanding)}</td></tr>)}</tbody>
    </table>
  </div>
  <small className="admin-finance-note">Collections include confirmed payments linked to orders in each sales channel.</small>
</section><div className="admin-finance-card admin-report-card"><span className="admin-eyebrow">REPORTING</span><h2>Financial reports</h2><p>Export the current payments and expenses ledger as CSV, or use Print / PDF to save a formatted report from your browser.</p><div><button className="admin-finance-primary" onClick={() => window.print()}><FileText size={16} /> Print report</button></div><small>{payments.length} payments and {expenses.length} expenses included</small></div></>; }

function Payments({ payments, orders, setPayments, show, setShow }) {
  const [form, setForm] = useState(blankPayment);
  const [saving, setSaving] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);

    try {
      const data = await recordManualPayment({
        orderId: form.order_id,
        amount: form.amount,
        method: form.method,
        reference: form.transaction_reference,
        notes: form.notes,
        requestId: createPaymentRequestId(),
      });
      const savedPayment = Array.isArray(data) ? data[0] : data;
      if (savedPayment) setPayments((current) => [savedPayment, ...current]);
      setForm(blankPayment);
      setShow(false);
    } catch (paymentError) {
      alert(paymentError.message || "Unable to record payment.");
    } finally {
      setSaving(false);
    }
  };

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const manualMethods = methods.filter((method) => method !== "mpesa");

  return <section className="admin-finance-card"><div className="admin-finance-card-heading"><div><span className="admin-eyebrow">PAYMENT LEDGER</span><h2>Recorded payments</h2></div><button className="admin-finance-primary" onClick={() => setShow(!show)}><Plus size={16} /> Record payment</button></div>{show && <form className="admin-finance-entry-form" onSubmit={save}><label>Order<select required value={form.order_id} onChange={(event) => update("order_id", event.target.value)}><option value="">Select order</option>{orders.map((order) => <option value={order.id} key={order.id}>{order.order_number || order.id} · {order.customer_name || "Customer"}</option>)}</select></label><label>Customer<input value={form.customer_name} onChange={(event) => update("customer_name", event.target.value)} /></label><label>Transaction reference<input required value={form.transaction_reference} onChange={(event) => update("transaction_reference", event.target.value)} placeholder="Cash receipt / bank reference" /></label><label>Amount received<input type="number" min="0" required value={form.amount} onChange={(event) => update("amount", event.target.value)} /></label><label>Payment method<select value={form.method} onChange={(event) => update("method", event.target.value)}>{manualMethods.map((method) => <option value={method} key={method}>{method.replace("_", " ")}</option>)}</select></label><label>Payment date<input type="date" required value={form.payment_date} onChange={(event) => update("payment_date", event.target.value)} /></label><label className="full">Notes<textarea value={form.notes} onChange={(event) => update("notes", event.target.value)} /></label><button className="admin-finance-primary" disabled={saving}><Save size={15} /> {saving ? "Saving..." : "Save payment"}</button></form>}<div className="admin-finance-table-wrap"><table className="admin-finance-table"><thead><tr><th>Date</th><th>Reference</th><th>Customer / Order</th><th>Method</th><th>Status</th><th>Amount</th></tr></thead><tbody>{payments.map((item) => <tr key={item.id}><td>{dateValue(item) ? new Date(dateValue(item)).toLocaleDateString("en-KE") : "—"}</td><td>{item.transaction_reference || "—"}</td><td>{item.customer_name || item.order_id || "Unlinked"}</td><td>{String(item.method || "").replace("_", " ")}</td><td><span className="admin-finance-status">{item.status || "recorded"}</span></td><td>{money(item.amount)}</td></tr>)}</tbody></table></div></section>;
}
function Expenses({ expenses, setExpenses, show, setShow }) { const [form, setForm] = useState(blankExpense); const [saving, setSaving] = useState(false); const save = async (event) => { event.preventDefault(); setSaving(true); const { data, error } = await supabase.from("expenses").insert({ ...form, amount: Number(form.amount) }).select("*").single(); if (error) alert(error.message); else { setExpenses((current) => [data, ...current]); setForm(blankExpense); setShow(false); } setSaving(false); }; const update = (field, value) => setForm((current) => ({ ...current, [field]: value })); const remove = async (id) => { if (!window.confirm("Delete this expense record?")) return; const { error } = await supabase.from("expenses").delete().eq("id", id); if (error) alert(error.message); else setExpenses((current) => current.filter((item) => item.id !== id)); }; return <section className="admin-finance-card"><div className="admin-finance-card-heading"><div><span className="admin-eyebrow">EXPENSE LEDGER</span><h2>Business expenses</h2></div><button className="admin-finance-primary" onClick={() => setShow(!show)}><Plus size={16} /> Add expense</button></div>{show && <form className="admin-finance-entry-form" onSubmit={save}><label>Expense category<select value={form.category} onChange={(event) => update("category", event.target.value)}>{expenseTypes.map((type) => <option value={type} key={type}>{type}</option>)}</select></label><label>Description<input required value={form.description} onChange={(event) => update("description", event.target.value)} /></label><label>Amount<input type="number" min="0" required value={form.amount} onChange={(event) => update("amount", event.target.value)} /></label><label>Expense date<input type="date" required value={form.expense_date} onChange={(event) => update("expense_date", event.target.value)} /></label><label>Reference<input value={form.reference} onChange={(event) => update("reference", event.target.value)} /></label><label>Notes<input value={form.notes} onChange={(event) => update("notes", event.target.value)} /></label><button className="admin-finance-primary" disabled={saving}><Save size={15} /> {saving ? "Saving..." : "Save expense"}</button></form>}<div className="admin-finance-table-wrap"><table className="admin-finance-table"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Reference</th><th>Amount</th><th /></tr></thead><tbody>{expenses.map((item) => <tr key={item.id}><td>{item.expense_date ? new Date(item.expense_date).toLocaleDateString("en-KE") : "Not available"}</td><td>{item.category}</td><td>{item.description}</td><td>{item.reference || "Not available"}</td><td>{money(item.amount)}</td><td><button className="admin-finance-delete" onClick={() => remove(item.id)} aria-label="Delete expense"><Trash2 size={15} /></button></td></tr>)}</tbody></table></div></section>; }
