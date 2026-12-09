import { useEffect, useMemo, useState } from "react";
import { MessageCircle, Plus, Save, Send, Trash2 } from "lucide-react";
import { OWNER_WHATSAPP_NUMBER } from "../config/business";
import { supabase } from "../lib/supabase";
import "../styles/admin-communications.css";
import "../styles/messaging.css";

const statuses = ["new", "in_progress", "replied", "resolved", "closed"];
const defaultTemplates = [
  { key: "welcome", title: "General reply", body: "Hello {customer}, thank you for contacting Luxury Furniture Murang'a. How may we help you today?" },
  { key: "delivery", title: "Delivery update", body: "Hello {customer}, we are preparing your furniture and will share the next delivery update soon." },
];

const waUrl = (text) => `https://wa.me/${OWNER_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
const labelStatus = (status) => status.replace("_", " ").replace(/^./, (letter) => letter.toUpperCase());

export default function AdminCommunications() {
  const [enquiries, setEnquiries] = useState([]);
  const [templates, setTemplates] = useState(defaultTemplates);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState("");
  const [filter, setFilter] = useState("all");
  const [tab, setTab] = useState("inbox");
  const [templateForm, setTemplateForm] = useState({ title: "", body: "" });
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const loadInbox = async () => {
    setLoading(true);
    const [{ data, error: enquiryError }, { data: templateData, error: templateError }] = await Promise.all([
      supabase.from("enquiries").select("*").order("last_message_at", { ascending: false }),
      supabase.from("communication_templates").select("*").order("created_at", { ascending: true }),
    ]);
    if (enquiryError) setError(enquiryError.message);
    else {
      const rows = data || [];
      const ids = rows.map((row) => row.id);
      const { data: messageRows } = ids.length
        ? await supabase.from("enquiry_messages").select("enquiry_id, sender_type, read_at").in("enquiry_id", ids)
        : { data: [] };
      const unread = (messageRows || []).reduce((counts, message) => {
        if (message.sender_type === "customer" && !message.read_at) counts[message.enquiry_id] = (counts[message.enquiry_id] || 0) + 1;
        return counts;
      }, {});
      setEnquiries(rows.map((row) => ({ ...row, unread_count: unread[row.id] || 0 })));
    }
    if (templateData?.length) setTemplates(templateData);
    if (templateError && !enquiryError) setError(templateError.message);
    setLoading(false);
  };

  useEffect(() => { loadInbox(); }, []);

  const selected = enquiries.find((enquiry) => enquiry.id === selectedId) || null;
  const visibleEnquiries = useMemo(() => filter === "all" ? enquiries : enquiries.filter((item) => item.status === filter), [enquiries, filter]);

  const openEnquiry = async (enquiry) => {
    setSelectedId(enquiry.id);
    setError("");
    const { data, error: messageError } = await supabase.from("enquiry_messages").select("*").eq("enquiry_id", enquiry.id).order("created_at", { ascending: true });
    if (messageError) setError(messageError.message);
    else setMessages(data || []);
    await supabase.rpc("mark_enquiry_messages_read", { p_enquiry_id: enquiry.id });
    setEnquiries((current) => current.map((item) => item.id === enquiry.id ? { ...item, unread_count: 0 } : item));
  };

  const updateStatus = async (status) => {
    if (!selected) return;
    const { error: updateError } = await supabase.from("enquiries").update({ status, updated_at: new Date().toISOString() }).eq("id", selected.id);
    if (updateError) setError(updateError.message);
    else setEnquiries((current) => current.map((item) => item.id === selected.id ? { ...item, status } : item));
  };

  const sendReply = async (event) => {
    event.preventDefault();
    if (!selected || !reply.trim()) return;
    setSending(true); setError("");
    const { error: sendError } = await supabase.rpc("send_admin_enquiry_message", { p_enquiry_id: selected.id, p_body: reply.trim() });
    if (sendError) setError(sendError.message);
    else { setReply(""); await openEnquiry(selected); await loadInbox(); }
    setSending(false);
  };

  const saveTemplate = async (event) => {
    event.preventDefault();
    const { data, error: saveError } = await supabase.from("communication_templates").insert({ title: templateForm.title.trim(), body: templateForm.body.trim() }).select("*").single();
    if (saveError) setError(saveError.message);
    else { setTemplates((current) => [...current, data]); setTemplateForm({ title: "", body: "" }); setShowTemplateForm(false); }
  };

  const deleteTemplate = async (template) => {
    if (!template.id || !window.confirm(`Delete ${template.title}?`)) return;
    const { error: deleteError } = await supabase.from("communication_templates").delete().eq("id", template.id);
    if (deleteError) setError(deleteError.message); else setTemplates((current) => current.filter((item) => item.id !== template.id));
  };

  return <main className="communications-shell">
    <header className="communications-header"><div><a href="/admin" className="admin-communication-back">← Dashboard</a><span className="admin-eyebrow">CUSTOMER COMMUNICATIONS</span><h1>Enquiries inbox</h1><p>Keep customer conversations together, reply from one place and track every resolution.</p></div><a className="admin-communication-primary" href={waUrl("Hello Luxury Furniture Murang'a, I need assistance.")} target="_blank" rel="noreferrer"><MessageCircle size={16} /> WhatsApp</a></header>
    {error && <div className="admin-dashboard-error" role="alert">{error}</div>}
    <nav className="communications-tabs"><button className={tab === "inbox" ? "active" : ""} onClick={() => setTab("inbox")}>Inbox</button><button className={tab === "templates" ? "active" : ""} onClick={() => setTab("templates")}>Templates</button></nav>
    {tab === "templates" ? <TemplatePanel templates={templates} form={templateForm} setForm={setTemplateForm} show={showTemplateForm} setShow={setShowTemplateForm} onSave={saveTemplate} onDelete={deleteTemplate} /> : <section className="communications-layout">
      <aside className="communications-inbox"><div className="communications-section-head"><div><span className="admin-eyebrow">INBOX</span><h2>{enquiries.length} enquiries</h2></div><select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter enquiries"><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{labelStatus(status)}</option>)}</select></div>{loading ? <p className="communications-empty">Loading enquiries...</p> : visibleEnquiries.length === 0 ? <p className="communications-empty">No enquiries match this filter.</p> : visibleEnquiries.map((enquiry) => <button key={enquiry.id} className={`enquiry-list-item ${selectedId === enquiry.id ? "selected" : ""}`} onClick={() => openEnquiry(enquiry)}><span className="enquiry-list-top"><strong>{enquiry.subject}</strong>{enquiry.unread_count > 0 && <b>{enquiry.unread_count}</b>}</span><span>{enquiry.name} · {enquiry.email}</span><small>{labelStatus(enquiry.status)} · {new Date(enquiry.last_message_at || enquiry.created_at).toLocaleDateString("en-KE")}</small></button>)}</aside>
      <section className="conversation-panel">{selected ? <><div className="conversation-header"><div><span className="admin-eyebrow">CONVERSATION</span><h2>{selected.subject}</h2><p>{selected.name} · {selected.email}{selected.phone ? ` · ${selected.phone}` : ""}</p></div><select value={selected.status} onChange={(event) => updateStatus(event.target.value)} aria-label="Enquiry status">{statuses.map((status) => <option key={status} value={status}>{labelStatus(status)}</option>)}</select></div><div className="message-history">{messages.map((message) => <article key={message.id} className={`message-bubble ${message.sender_type}`}><p>{message.body}</p><small>{message.sender_type === "admin" ? "Your team" : selected.name} · {new Date(message.created_at).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}</small></article>)}</div><form className="conversation-reply" onSubmit={sendReply}><textarea value={reply} onChange={(event) => setReply(event.target.value)} rows="4" placeholder="Write a reply to this customer..." required /><div className="reply-actions"><select value="" onChange={(event) => { if (event.target.value) setReply((current) => `${current}${current ? "\n\n" : ""}${event.target.value.replaceAll("{customer}", selected.name)}`); }} aria-label="Insert template"><option value="">Insert template...</option>{templates.map((template) => <option key={template.id || template.key} value={template.body}>{template.title}</option>)}</select><button className="admin-communication-primary" disabled={sending}><Send size={15} /> {sending ? "Sending..." : "Send reply"}</button></div></form></> : <div className="communications-empty conversation-empty"><MessageCircle size={36} /><h2>Select an enquiry</h2><p>Choose a customer message to view its history and reply.</p></div>}</section>
    </section>}
  </main>;
}

function TemplatePanel({ templates, form, setForm, show, setShow, onSave, onDelete }) {
  return <section className="template-panel"><div className="communications-section-head"><div><span className="admin-eyebrow">MESSAGE LIBRARY</span><h2>Reusable replies</h2></div><button className="admin-communication-secondary" onClick={() => setShow(!show)}><Plus size={15} /> Add template</button></div>{show && <form className="template-form" onSubmit={onSave}><label>Template title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label><label>Message body<textarea rows="4" value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} required /></label><button className="admin-communication-primary"><Save size={15} /> Save template</button></form>}<div className="template-grid">{templates.map((template) => <article className="template-card" key={template.id || template.key}><div><h3>{template.title}</h3>{template.id && <button onClick={() => onDelete(template)} aria-label={`Delete ${template.title}`}><Trash2 size={14} /></button>}</div><p>{template.body}</p></article>)}</div><p className="communications-note">Use <code>{"{customer}"}</code> to personalise a reply.</p></section>;
}
