import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import BrandLogo from "../components/BrandLogo";
import "../styles/admin-auth.css";

export default function AdminLogin() {
  const { login, logout, user, loading, isAdmin } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [message, setMessage] = useState("");

  if (loading) return <div className="auth-loading">Loading...</div>;
  if (user && isAdmin) {
    window.location.replace("/admin");
    return <div className="auth-loading">Opening administration...</div>;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(""); setMessage(""); setSubmitting(true);
    try {
      if (resetMode) {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/account?reset=1` });
        if (resetError) throw resetError;
        setMessage(`If an account exists for ${email.trim()}, a password reset link has been sent.`);
        return;
      }
      const { profile } = await login(email.trim(), password);
      if (!profile || !["owner", "admin", "sales_staff", "inventory_staff", "finance_staff"].includes(profile.role)) {
        await logout();
        throw new Error("You do not have permission to access the administrator dashboard.");
      }
      window.location.replace("/admin");
    } catch (submitError) {
      setError(submitError.message || "Unable to sign in. Please try again.");
    } finally { setSubmitting(false); }
  };

  return (
    <main className="admin-auth-page">
      <section className="admin-auth-brand"><div className="admin-brand-content">
        <BrandLogo className="brand-logo--admin-login" />
        <span className="admin-brand-label">LUXURY FURNITURE</span>
        <h1>MURANG&apos;A<span>ADMINISTRATION</span></h1>
        <div className="admin-brand-divider" />
        <p>Manage your furniture collection, products and customer experience from one place.</p>
        <span className="admin-brand-footer">ELEGANCE IN EVERY DETAIL</span>
      </div></section>
      <section className="admin-auth-form-section"><div className="admin-auth-form-wrapper">
        <a href="/" className="admin-back-link">← Back to Store</a>
        <div className="admin-lock-icon" aria-hidden="true">▣</div>
        <span className="admin-form-eyebrow">WELCOME BACK</span>
        <h2>{resetMode ? "Reset Your Password" : "Sign In To Continue"}</h2>
        <p className="admin-form-description">{resetMode ? "Enter your administrator email to receive a secure reset link." : "Enter your credentials to access your furniture management dashboard."}</p>
        <form onSubmit={handleSubmit}>
          <label htmlFor="admin-email">Email Address</label>
          <input id="admin-email" type="email" placeholder="Enter your email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required />
          {!resetMode && <><label htmlFor="admin-password">Password</label><input id="admin-password" type="password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></>}
          {error && <div className="admin-auth-error" role="alert">{error}</div>}
          {message && <div className="admin-auth-success" role="status">{message}</div>}
          <button type="submit" className="admin-login-button" disabled={submitting}>{submitting ? "Please wait..." : resetMode ? "Send Reset Link" : "Sign In"}</button>
        </form>
        <button type="button" className="admin-auth-link-button" onClick={() => { setResetMode(!resetMode); setError(""); setMessage(""); }}>{resetMode ? "Back to sign in" : "Forgot password?"}</button>
        <div className="admin-auth-security"><span aria-hidden="true">▣</span> Secure administrator authentication</div>
      </div></section>
    </main>
  );
}
