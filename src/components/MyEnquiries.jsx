import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";

const statusLabel = (status) => status.replace("_", " ").replace(/^./, (letter) => letter.toUpperCase());

export default function MyEnquiries() {
  const { user, profile } = useAuth();
  const [enquiries, setEnquiries] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!user || profile?.is_active === false) return;
    const { data, error: loadError } = await supabase.from("enquiries").select("*").eq("customer_id", user.id).order("last_message_at", { ascending: false });
    if (loadError) setError(loadError.message); else setEnquiries(data || []);
  };
  useEffect(() => { load(); }, [user, profile?.is_active]);

  const open = async (enquiry) => {
    setSelected(enquiry); setError("");
    const { data, error: messageError } = await supabase.from("enquiry_messages").select("*").eq("enquiry_id", enquiry.id).order("created_at", { ascending: true });
    if (messageError) setError(messageError.message); else setMessages(data || []);
    await supabase.rpc("mark_enquiry_messages_read", { p_enquiry_id: enquiry.id });
  };

  const send = async (event) => {
    event.preventDefault();
    if (!selected || !reply.trim() || profile?.is_active === false) return;
    setBusy(true); setError("");
    const { error: sendError } = await supabase.rpc("send_customer_enquiry_message", { p_enquiry_id: selected.id, p_body: reply.trim() });
    if (sendError) setError(sendError.message);
    else { setReply(""); await open(selected); await load(); }
    setBusy(false);
  };

 return <section className="my-enquiries"><div className="my-enquiries-heading"><div><span className="account-eyebrow">YOUR CONVERSATIONS</span><h2>My Enquiries</h2></div><span>{enquiries.length} {enquiries.length === 1 ? "enquiry" : "enquiries"}</span></div>{profile?.is_active === false ? <p className="account-error">Your account is inactive. Enquiry access and replies are disabled.</p> : <div className="my-enquiries-layout"><div className="my-enquiry-list">{enquiries.length === 0 ? <p className="my-enquiries-empty">Your submitted enquiries will appear here.</p> : enquiries.map((enquiry) => <button key={enquiry.id} className={selected?.id === enquiry.id ? "selected" : ""} onClick={() => open(enquiry)}><strong>{enquiry.subject}</strong><span>{statusLabel(enquiry.status)}</span><small>{new Date(enquiry.last_message_at || enquiry.created_at).toLocaleDateString("en-KE")}</small></button>)}</div><div className="my-enquiry-conversation">{selected ? <><div className="my-enquiry-conversation-head"><h3>{selected.subject}</h3><span>{statusLabel(selected.status)}</span></div><div className="my-enquiry-messages">{messages.map((message) => <article key={message.id} className={`message-bubble ${message.sender_type}`}><p>{message.body}</p><small>{message.sender_type === "admin" ? "Luxury Furniture team" : "You"} · {new Date(message.created_at).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}{message.sender_type === "customer" ? ` · ${message.read_at ? "Read" : "Sent"}` : ""}</small></article>)}</div><form onSubmit={send}><textarea value={reply} onChange={(event) => setReply(event.target.value)} rows="3" placeholder="Reply to our team..." required /><button className="account-submit" disabled={busy}>{busy ? "Sending..." : "Send reply →"}</button></form></> : <p className="my-enquiries-empty">Select an enquiry to view the conversation.</p>}</div></div>}{error && <p className="account-error" role="alert">{error}</p>}</section>;
}
