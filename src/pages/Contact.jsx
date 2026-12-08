import { useState } from "react";
import { STORE_EMAIL } from "../config/business";
import "../styles/contact.css";

const BUSINESS_PHONE = "+254 703 905971";
const BUSINESS_EMAIL = STORE_EMAIL;

export default function Contact() {
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setSubmitted(false);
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
              <h2>Message Prepared</h2>
              <p>Your message has been captured in this temporary preview. It has not been transmitted.</p>
              <button type="button" onClick={() => { setForm({ name: "", email: "", phone: "", subject: "", message: "" }); setSubmitted(false); }}>
                Write Another Message
              </button>
            </div>
          ) : (
            <>
              <span className="contact-eyebrow">SEND US A MESSAGE</span>
              <h2>Contact Form</h2>
              <p className="contact-form-intro">Complete the details below and tell us how we can assist you.</p>
              <form onSubmit={(event) => { event.preventDefault(); setSubmitted(true); }}>
                <div className="contact-form-row">
                  <Field label="Full Name *" name="name" value={form.name} onChange={update} placeholder="Your name" required />
                  <Field label="Phone Number" name="phone" value={form.phone} onChange={update} placeholder="Your phone number" />
                </div>
                <Field label="Email Address *" name="email" type="email" value={form.email} onChange={update} placeholder="Your email address" required />
                <Field label="Subject *" name="subject" value={form.subject} onChange={update} placeholder="What is your enquiry about?" required />
                <Field label="Your Message *" name="message" value={form.message} onChange={update} placeholder="Write your message here..." textarea required />
                <button type="submit" className="contact-submit-button">Prepare Message →</button>
                <p className="contact-privacy-note">A connected sending service is required before this message can be transmitted.</p>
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
