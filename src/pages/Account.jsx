import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import BrandLogo from "../components/BrandLogo";
import MyEnquiries from "../components/MyEnquiries";
import "../styles/account.css";

export default function Account() {
  const { user, profile, loading, login, logout } = useAuth();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [savePassword, setSavePassword] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  const [otp, setOtp] = useState("");

  const update = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
    setError("");
    setMessage("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (mode === "signup") {
        const fullName = form.name.trim();
        const email = form.email.trim();

        if (!fullName) throw new Error("Please enter your full name.");

        const { data, error: signupError } = await supabase.auth.signUp({
          email,
          password: form.password,
          options: {
            data: {
              full_name: fullName,
              phone: form.phone.trim(),
            },
          },
        });

        if (signupError) throw signupError;

        if (data.session) {
          setMessage(
            "Your account has been created successfully. You are now signed in."
          );
        } else {
          setVerificationEmail(email);
          setOtp("");
          setOtpStep(true);
          setMessage(`We sent a 6-digit verification code to ${email}.`);
        }
      } else {
        await login(form.email.trim(), form.password);

        if (savePassword && window.PasswordCredential && navigator.credentials?.store) {
          try {
            await navigator.credentials.store(
              new window.PasswordCredential({
                id: form.email.trim(),
                password: form.password,
              })
            );
          } catch {
            // Password-manager support is optional; login remains successful.
          }
        }

        setMessage("Welcome back! You are successfully signed in.");
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const verifySignupOtp = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: verificationEmail,
        token: otp.trim(),
        type: "signup",
      });

      if (verifyError) throw verifyError;

      setOtpStep(false);
      setMessage("Your email has been verified. You are now signed in.");
    } catch (err) {
      setError(err.message || "The verification code is invalid or expired.");
    } finally {
      setBusy(false);
    }
  };

  const resendSignupOtp = async () => {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: verificationEmail,
      });

      if (resendError) throw resendError;
      setMessage(`A new 6-digit verification code was sent to ${verificationEmail}.`);
    } catch (err) {
      setError(err.message || "Unable to resend the verification code.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <main className="account-page">
        <section className="account-card">
          <div className="account-form-panel">
            <h2>Loading your account...</h2>
          </div>
        </section>
      </main>
    );
  }

  if (user) {
    return (
      <main className="account-page">
        <section className="account-card">
          <div className="account-intro">
            <span>WELCOME HOME</span>
            <h1>
              Make space for
              <br />
              <em>beautiful living.</em>
            </h1>
            <p>Your Luxury Furniture account is ready.</p>
            <BrandLogo className="brand-logo--account" />
          </div>
          <div className="account-form-panel">
            <h2>
              Welcome, {profile?.full_name || user.user_metadata?.full_name || user.email}
            </h2>
            <p>{user.email}</p>
            {profile?.phone && <p>{profile.phone}</p>}
            {message && <p role="status">{message}</p>}
            <button
              type="button"
              className="account-submit"
              onClick={() => {
                window.location.href = "/shop";
              }}
            >
              Continue Shopping →
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await logout();
                } catch (err) {
                  setError(err.message);
                }
              }}
            >
              Log Out
            </button>
            {error && <p role="alert">{error}</p>}
            <MyEnquiries />
          </div>
        </section>
      </main>
    );
  }

  if (otpStep) {
    return (
      <main className="account-page">
        <section className="account-card">
          <div className="account-intro">
            <span>SECURE YOUR ACCOUNT</span>
            <h1>
              One small
              <br />
              <em>step to begin.</em>
            </h1>
            <p>
              Enter the verification code sent to your email to activate your
              Luxury Furniture account.
            </p>
            <BrandLogo className="brand-logo--account" />
          </div>
          <div className="account-form-panel">
            <span className="account-eyebrow">EMAIL VERIFICATION</span>
            <h2>Enter your code.</h2>
            <p className="account-form-copy">
              We sent a 6-digit code to <strong>{verificationEmail}</strong>.
              The code expires shortly.
            </p>
            <form onSubmit={verifySignupOtp}>
              <label>
                6-digit verification code
                <input
                  className="account-otp-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength="6"
                  pattern="[0-9]{6}"
                  value={otp}
                  onChange={(event) => {
                    setOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
                    setError("");
                  }}
                  placeholder="000000"
                  required
                />
              </label>
              {error && <p role="alert" className="account-error">{error}</p>}
              {message && <p role="status" className="account-success">{message}</p>}
              <button
                type="submit"
                className="account-submit"
                disabled={busy || otp.length !== 6}
              >
                {busy ? "Verifying..." : "Verify Email"}
                <span>→</span>
              </button>
            </form>
            <button
              type="button"
              className="account-resend"
              onClick={resendSignupOtp}
              disabled={busy}
            >
              Send a new code
            </button>
            <button
              type="button"
              className="account-link-button"
              onClick={() => {
                setOtpStep(false);
                setError("");
                setMessage("");
              }}
            >
              Use a different email
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="account-page">
      <section className="account-card">
        <div className="account-intro">
          <span>WELCOME HOME</span>
          <h1>
            Make space for
            <br />
            <em>beautiful living.</em>
          </h1>
          <p>
            Save your favourite furniture, follow your enquiries and enjoy a
            more personal shopping experience.
          </p>
          <BrandLogo className="brand-logo--account" />
        </div>
        <div className="account-form-panel">
          <div className="account-tabs">
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => {
                setMode("login");
                setError("");
                setMessage("");
              }}
            >
              Log In
            </button>
            <button
              type="button"
              className={mode === "signup" ? "active" : ""}
              onClick={() => {
                setMode("signup");
                setError("");
                setMessage("");
              }}
            >
              Create Account
            </button>
          </div>
          <form onSubmit={handleSubmit}>
            <span className="account-eyebrow">
              {mode === "login" ? "RETURNING CUSTOMER" : "NEW CUSTOMER"}
            </span>
            <h2>
              {mode === "login" ? "Welcome back." : "Create your account."}
            </h2>
            <p className="account-form-copy">
              {mode === "login"
                ? "Log in to continue your furniture journey."
                : "Join us and keep everything you love in one place."}
            </p>
            {mode === "signup" && (
              <label>
                Full name
                <input
                  name="name"
                  value={form.name}
                  onChange={update}
                  placeholder="Your full name"
                  required
                />
              </label>
            )}
            {mode === "signup" && (
              <label>
                Phone number
                <input
                  name="phone"
                  type="tel"
                  value={form.phone}
                  onChange={update}
                  placeholder="+254 700 000000"
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="username"
                value={form.email}
                onChange={update}
                placeholder="you@example.com"
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={form.password}
                onChange={update}
                placeholder="Enter your password"
                required
                minLength="6"
              />
            </label>
            {mode === "login" && (
              <label className="account-save-password">
                <input
                  type="checkbox"
                  checked={savePassword}
                  onChange={(event) => setSavePassword(event.target.checked)}
                />
                Save password in this browser
              </label>
            )}
            {error && <p role="alert" className="account-error">{error}</p>}
            {message && <p role="status" className="account-success">{message}</p>}
            <button type="submit" className="account-submit" disabled={busy}>
              {busy
                ? "Please wait..."
                : mode === "login"
                  ? "Log In"
                  : "Create Account"}
              <span>→</span>
            </button>
            <p className="account-note">
              Your account is securely managed by Supabase.
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
