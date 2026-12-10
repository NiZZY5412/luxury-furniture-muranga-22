import { useEffect, useState } from "react";
import { STORE_EMAIL } from "../config/business";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { validateEnquiry } from "../lib/validation";
import "../styles/contact.css";
import "../styles/messaging.css";

const BUSINESS_PHONE = "+254 703 905971";
const BUSINESS_EMAIL = STORE_EMAIL;

export default function Contact() {
  const { user, profile } = useAuth();
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });

  useEffect(() => {
    if (!user) return;
    setForm((current) => ({
      ...current,
      name: current.name || profile?.full_name || user.user_metadata?.full_name || "",
      email: current.email || user.email || "",
      phone: current.phone || profile?.phone || user.user_metadata?.phone || "",
    }));
  }, [user, profile]);

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setSubmitted(false);
    setError("");
  };

  const submitEnquiry = async (event) => {
    event.preventDefault();
    const validationError = validateEnquiry(form);
    if (validationError) { setError(validationError); return; }
    setBusy(true);
    setError("");
    try {
      if (user && profile?.is_active === false) throw new Error("Your account is inactive and cannot send enquiries.");
      const { error: enquiryError } = await supabase.rpc("create_customer_enquiry", {
        p_name: form.name.trim(), p_email: form.email.trim(), p_phone: form.phone.trim() || null,
        p_subject: form.subject.trim(), p_body: form.message.trim(),
      });
      if (enquiryError) throw enquiryError;
      setSubmitted(true);
    } catch (submitError) {
      setError(submitError.message || "Unable to send your enquiry. Please try again.");
    } finally { setBusy(false); }
  };

  const contactDetails = [
    ["☎", "Phone / WhatsApp", BUSINESS_PHONE],
    ["@", "Email", BUSINESS_EMAIL],
    ["⌖", "Our Location", "Murang'a, Kenya"],
    ["◌", "Product Enquiries", "Ask about product availability, dimensions, materials, finishes, colour options, delivery timelines and care guidance. We can also help you compare pieces, clarify specifications and prepare a quotation for your space."],
  ];

  return (
    <main className="contact-page">
      <section className="contact-hero">
        <span>WE WOULD LOVE TO HEAR FROM YOU</span>
        <h1>Let's Start a <em>Conversation.</em></h1>
        <p>Have a question about our furniture collections? Send us a message and let us know how we can help.</p>
      </section>

      <section className="contact-main">
        <div className="contact-information">
          <span className="contact-eyebrow">GET IN TOUCH</span>
          <h2>We're Here to <em>Help.</em></h2>
          <p>Whether you're exploring furniture options, looking for product information or need assistance with an enquiry, we'd love to hear from you.</p>

          {contactDetails.map(([icon, title, text]) => (
            <div className={`contact-detail-card ${title === "Product Enquiries" ? "contact-detail-card--enquiry" : ""}`} key={title}>
              <div className="contact-detail-icon">{icon}</div>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="contact-form-card">
          {submitted ? (
            <div className="contact-success">
              <div className="contact-success-icon">✓</div>
              <h2>Enquiry Sent</h2>
              <p>Your enquiry has been sent to our team. You can continue the conversation from My Enquiries after signing in.</p>
              <button type="button" onClick={() => { setForm({ name: "", email: "", phone: "", subject: "", message: "" }); setSubmitted(false); }}>
                Write Another Message
              </button>
            </div>
          ) : (
            <>
              <span className="contact-eyebrow">SEND US A MESSAGE</span>
              <h2>Contact Form</h2>
              <p className="contact-form-intro">Complete the details below and tell us how we can assist you.</p>
              <form onSubmit={submitEnquiry}>
                <div className="contact-form-row">
                  <Field label="Full Name *" name="name" value={form.name} onChange={update} placeholder="Your name" required minLength="2" maxLength="80" pattern="[A-Za-zÀ-ÖØ-öø-ÿ .'-]{2,80}" />
                  <Field label="Phone Number" name="phone" value={form.phone} onChange={update} placeholder="Your phone number" maxLength="20" pattern="[0-9+\- ]{9,20}" />
                </div>
                <Field label="Email Address *" name="email" type="email" value={form.email} onChange={update} placeholder="Your email address" required maxLength="160" />
                <Field label="Subject *" name="subject" value={form.subject} onChange={update} placeholder="What is your enquiry about?" required minLength="3" maxLength="140" />
                <Field label="Your Message *" name="message" value={form.message} onChange={update} placeholder="Write your message here..." textarea required minLength="10" maxLength="2000" />
                {error && <p className="contact-error" role="alert">{error}</p>}
                <button type="submit" className="contact-submit-button" disabled={busy}>{busy ? "Sending..." : "Send Enquiry →"}</button>
                <p className="contact-privacy-note">Your message is securely stored for our team and kept with your account when you are signed in.</p>
              </form>
            </>
          )}
        </div>
      </section>

      <section className="contact-bottom">
        <span>LET'S CONNECT</span>
        <h2>Furniture Questions?<br /><em>We're Happy to Help.</em></h2>
        <p>Explore our collections or prepare an enquiry for the team.</p>
      </section>
    </main>
  );
}

function Field({ label, name, value, onChange, placeholder, textarea, ...props }) {
  return (
    <div className="contact-field">
      <label htmlFor={`contact-${name}`}>{label}</label>
      {textarea ? (
        <textarea id={`contact-${name}`} name={name} value={value} onChange={onChange} placeholder={placeholder} rows={6} {...props} />
      ) : (
        <input id={`contact-${name}`} name={name} value={value} onChange={onChange} placeholder={placeholder} {...props} />
      )}
    </div>
  );
}
