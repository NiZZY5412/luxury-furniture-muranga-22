import { useEffect, useState } from "react";
import { KeyRound, Lock, Plus, Save, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { supabase } from "../lib/supabase";
import "../styles/admin-staff.css";
import "../styles/admin-staff-customer.css";

const roles = ["owner", "admin", "sales_staff", "inventory_staff", "finance_staff"];
const roleLabel = (value) => String(value || "").replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());

export default function AdminStaff() {
  const [staff, setStaff] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loginHistory, setLoginHistory] = useState([]);
  const [form, setForm] = useState({ email: "", full_name: "", role: "sales_staff" });
  const [showInvite, setShowInvite] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    const [profiles, audit, logins] = await Promise.all([
      supabase.from("profiles").select("*"),
      supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(50),
      supabase.from("login_history").select("*").order("created_at", { ascending: false }).limit(50),
    ]);
    setStaff(profiles.data || []);
    setLogs(audit.data || []);
    setLoginHistory(logins.data || []);
    if (profiles.error || audit.error || logins.error) setError("Create the audit_logs and login_history tables to activate all security history controls.");
  };

  useEffect(() => { load(); }, []);

  const updateRole = async (member, role) => {
    const { error: updateError } = await supabase.from("profiles").update({ role }).eq("id", member.id);
    if (updateError) setError(updateError.message);
    else setStaff((current) => current.map((item) => item.id === member.id ? { ...item, role } : item));
  };

  const updateCustomerStatus = async (member) => {
    setError("");
    const next = member.is_customer !== true;
    const { error: updateError } = await supabase.from("profiles").update({ is_customer: next }).eq("id", member.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setStaff((current) => current.map((item) => item.id === member.id ? { ...item, is_customer: next } : item));
  };

  const toggleActive = async (member) => {
    setError("");
    if (member.role === "owner") {
      setError("Owner accounts cannot be changed here.");
      return;
    }
    const next = member.is_active === false;
    let reason = "";
    if (!next) {
      reason = window.prompt(`Why are you deactivating ${member.full_name || member.email}?`);
      if (reason === null || !reason.trim()) return;
    }
    const confirmed = window.confirm(next ? `Reactivate ${member.email || member.full_name}?` : `Deactivate ${member.email || member.full_name}? They will lose account access.`);
    if (!confirmed) return;
    const { data, error: actionError } = await supabase.functions.invoke("admin-manage-customer", { body: { userId: member.id, action: next ? "activate" : "deactivate", reason } });

    if (actionError || !data?.success) {
      let errorMessage =
        data?.error ||
        actionError?.message ||
        "Could not update customer account.";

      if (actionError?.context instanceof Response) {
        try {
          const response = await actionError.context.json();

          errorMessage =
            response.error ||
            response.message ||
            errorMessage;
        } catch {
          // Keep the original error message.
        }
      }

      console.error("Account management error:", errorMessage);

      setError(errorMessage);
      alert(errorMessage);
      return;
    }

    setStaff((current) => current.map((item) => item.id === member.id ? { ...item, is_active: next } : item));
    await load();
    alert(next ? "Customer account successfully activated." : "Customer account successfully deactivated.");
  };

  const resetPassword = async (member) => {
    if (!member.email) return;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(member.email, { redirectTo: `${window.location.origin}/account` });
    if (resetError) setError(resetError.message);
    else alert("Password recovery email requested.");
  };

  const invite = async (event) => {
    event.preventDefault();
    const { error: inviteError } = await supabase.from("staff_invites").insert({ email: form.email, full_name: form.full_name, role: form.role, status: "pending" });
    if (inviteError) setError(inviteError.message);
    else { setShowInvite(false); setForm({ email: "", full_name: "", role: "sales_staff" }); alert("Invitation recorded. Connect the secure server-side invite function to send the email."); }
  };

  return <div className="admin-staff-page"><header className="admin-staff-header"><div><a className="admin-staff-back" href="/admin">← Dashboard</a><span className="admin-eyebrow">ACCESS CONTROL</span><h1>Staff Management</h1><p>Manage administrator roles, customer status and account access. Customer status is separate from staff permissions.</p></div><button className="admin-staff-primary" onClick={() => setShowInvite(!showInvite)}><Plus size={16} /> Invite staff</button></header>{error && <div className="admin-dashboard-error" role="alert">{error}</div>}{showInvite && <form className="admin-staff-invite" onSubmit={invite}><span className="admin-eyebrow">STAFF INVITATION</span><div><label>Full name<input required value={form.full_name} onChange={(event) => setForm((current) => ({ ...current, full_name: event.target.value }))} /></label><label>Email<input type="email" required value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} /></label><label>Role<select value={form.role} onChange={(event) => setForm((current) => ({ ...current, role: event.target.value }))}>{roles.filter((role) => role !== "owner").map((role) => <option value={role} key={role}>{roleLabel(role)}</option>)}</select></label></div><button className="admin-staff-primary"><Save size={15} /> Record invitation</button></form>}<section className="admin-staff-card"><div className="admin-staff-card-head"><div><span className="admin-eyebrow">TEAM ACCESS</span><h2>{staff.length} staff profiles</h2></div><ShieldCheck size={21} /></div><div className="admin-staff-table-wrap"><table className="admin-staff-table"><thead><tr><th>Staff member</th><th>Role</th><th>Customer</th><th>Status</th><th>Security actions</th></tr></thead><tbody>{staff.map((member) => <tr key={member.id}><td><strong>{member.full_name || "Unnamed staff"}</strong><small>{member.email || "No email"}</small></td><td><select value={member.role || "admin"} onChange={(event) => updateRole(member, event.target.value)}>{roles.map((role) => <option value={role} key={role}>{roleLabel(role)}</option>)}</select></td><td><button className={`staff-customer-toggle ${member.is_customer === true ? "selected" : ""}`} onClick={() => updateCustomerStatus(member)}>{member.is_customer === true ? "Customer" : "Set as customer"}</button></td><td><span className={member.is_active === false ? "staff-inactive" : "staff-active"}>{member.is_active === false ? "Inactive" : "Active"}</span></td><td><div className="admin-staff-actions"><button onClick={() => toggleActive(member)}>{member.is_active === false ? <UserCheck size={14} /> : <UserX size={14} />} {member.is_active === false ? "Activate" : "Deactivate"}</button><button onClick={() => resetPassword(member)}><KeyRound size={14} /> Reset password</button></div></td></tr>)}</tbody></table></div></section><div className="admin-staff-log-grid"><LogCard title="Audit logs" icon={<Lock size={17} />} rows={logs} empty="No audit logs recorded." /><LogCard title="Login history" icon={<UserCheck size={17} />} rows={loginHistory} empty="No login history recorded." /></div></div>;
}

function LogCard({ title, icon, rows, empty }) { return <section className="admin-staff-card"><div className="admin-staff-card-head"><h2>{title}</h2>{icon}</div>{rows.length === 0 ? <p className="admin-staff-muted">{empty}</p> : <div className="admin-staff-logs">{rows.slice(0, 8).map((row) => <div key={row.id}><strong>{row.action || row.event || "Account event"}</strong><small>{row.email || row.user_id || "Staff"} · {row.created_at ? new Date(row.created_at).toLocaleString("en-KE") : "—"}</small></div>)}</div>}</section>; }
