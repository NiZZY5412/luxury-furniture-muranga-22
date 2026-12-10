
import { useAuth } from "../context/AuthContext";
import { MessageCircle, Headset } from "lucide-react";
import Contact from "./Contact";
import MyEnquiries from "../components/MyEnquiries";
import "../styles/messaging.css";

export default function CustomerMessages() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="communications-shell customer-messages-page">
        <div className="customer-messages-loading">
          <MessageCircle size={28} />
          <p>Loading your conversations...</p>
        </div>
      </main>
    );
  }

  if (!user) return <Contact />;

  return (
    <main className="communications-shell customer-messages-page">

      <header className="customer-chat-hero">
        <div className="customer-chat-hero-content">
          <span className="customer-chat-eyebrow">
            LUXURY FURNITURE MURANG'A
          </span>

          <h1>Messages with our team</h1>

          <p>
            We're here to help. Chat with our team about products,
            orders, payments and deliveries.
          </p>
        </div>

        <div className="customer-chat-hero-icon">
          <Headset size={38} strokeWidth={1.4} />
        </div>
      </header>

      <section className="customer-messaging-section">
        <div className="customer-messaging-heading">
          <div>
            <span>YOUR PRIVATE SUPPORT CENTRE</span>
            <h2>Customer conversations</h2>
          </div>
        </div>

        <MyEnquiries />
      </section>

    </main>
  );
}
