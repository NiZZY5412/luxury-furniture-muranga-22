import { useEffect, useState } from "react";
import { Check, Save } from "lucide-react";
import { SITE_DEFAULTS, useSiteContent } from "../context/SiteContentContext";
import { supabase } from "../lib/supabase";
import AdminRoute from "../components/AdminRoute";
import "../styles/admin-content.css";

const sections = [
  ["home", "Homepage", ["eyebrow", "title", "description", "image_url", "promo_title", "promo_body", "featured_collection_text"]],
  ["about", "About Us", ["eyebrow", "title", "subtitle", "body"]],
  ["contact", "Contact", ["eyebrow", "title", "body", "phone", "whatsapp", "email", "location"]],
  ["faq", "FAQ", ["eyebrow", "title", "body"]],
  ["shipping", "Shipping", ["eyebrow", "title", "body"]],
  ["returns", "Returns", ["eyebrow", "title", "body"]],
  ["privacy", "Privacy", ["eyebrow", "title", "body"]],
  ["terms", "Terms", ["eyebrow", "title", "body"]],
  ["social", "Social links", ["instagram", "facebook", "tiktok"]],
];

const labels = { eyebrow: "Eyebrow", title: "Page title", subtitle: "Subtitle", description: "Description", body: "Content", image_url: "Hero image URL", phone: "Phone", whatsapp: "WhatsApp number", email: "Email", location: "Location", promo_title: "Promotion heading", promo_body: "Promotion text", featured_collection_text: "Featured collections text", instagram: "Instagram URL", facebook: "Facebook URL", tiktok: "TikTok URL" };

export default function AdminContent() {
  const { content, refresh } = useSiteContent();
  const [selected, setSelected] = useState("home");
  const [form, setForm] = useState({});
  const [status, setStatus] = useState("");
  const section = sections.find(([key]) => key === selected);

  useEffect(() => { setForm({ ...(SITE_DEFAULTS[selected] || {}), ...(content[selected] || {}), ...(content[selected]?.social_links || {}) }); setStatus(""); }, [selected, content]);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const save = async (event) => {
    event.preventDefault(); setStatus("Saving...");
    const columns = new Set(["eyebrow", "title", "subtitle", "description", "body", "image_url", "phone", "whatsapp", "email", "location"]);
    const fields = Object.fromEntries(section[2].filter((key) => columns.has(key)).map((key) => [key, form[key] || ""]));
    const metadata = Object.fromEntries(section[2].filter((key) => !columns.has(key) && !["instagram", "facebook", "tiktok"].includes(key)).map((key) => [key, form[key] || ""]));
    const social = Object.fromEntries(["instagram", "facebook", "tiktok"].map((key) => [key, form[key] || ""]).filter(([, value]) => value));
    const { error } = await supabase.from("site_content").upsert({ page_key: selected, ...fields, metadata, social_links: social, updated_at: new Date().toISOString() }, { onConflict: "page_key" });
    if (error) { setStatus(error.message); return; }
    await refresh(); setStatus("Saved");
  };
  return <AdminRoute permission="content"><div className="admin-content-layout"><aside className="admin-content-side"><a href="/admin" className="admin-content-back">← Dashboard</a><span className="admin-eyebrow">CONTENT MANAGEMENT</span><h1>Website Content</h1><p>Update the storefront without editing React code.</p><nav>{sections.map(([key, label]) => <button className={selected === key ? "active" : ""} key={key} onClick={() => setSelected(key)}>{label}</button>)}</nav></aside><main className="admin-content-main"><div className="admin-content-heading"><div><span className="admin-eyebrow">EDIT SECTION</span><h2>{section[1]}</h2></div>{status && <span className="admin-content-status"><Check size={16} /> {status}</span>}</div><form onSubmit={save} className="admin-content-form">{section[2].map((key) => <label key={key}>{labels[key]}{key === "body" || key.includes("description") || key.includes("promo_body") || key.includes("collection") ? <textarea rows={key === "body" ? 12 : 5} value={form[key] || ""} onChange={(event) => update(key, event.target.value)} /> : <input value={form[key] || ""} onChange={(event) => update(key, event.target.value)} />}</label>)}<button className="admin-content-save" type="submit"><Save size={18} /> Save {section[1]}</button></form></main></div></AdminRoute>;
}
