import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const SiteContentContext = createContext(null);

export const SITE_DEFAULTS = {
  home: { eyebrow: "THE ART OF LUXURY LIVING", title: "Elevate Your Living Space.", description: "Discover exceptional furniture that transforms ordinary spaces into extraordinary experiences. Elegance, comfort and craftsmanship in every detail.", image_url: "" },
  about: {
    eyebrow: "OUR STORY · OUR CRAFT · OUR COMMUNITY",
    title: "A Beautiful Space Begins With Furniture.",
    subtitle: "Thoughtfully selected furniture and personal service for homes, workspaces and welcoming interiors in Murang'a and beyond.",
    body: "OPENING HOOK::LUXURY FURNITURE MURANG'A helps people create beautiful, comfortable spaces through carefully selected furniture with timeless character, practical function and a refined sense of style. Our mission is to make quality furniture and thoughtful interior choices accessible to customers who want spaces that feel personal, lasting and genuinely welcoming.\n\nOUR STORY::Rooted in Murang'a, our business began with a simple belief: every room deserves furniture that serves real life beautifully. We continue to grow through local relationships, customer recommendations and a commitment to making each purchase clear, considered and personal, whether a customer is furnishing one room or an entire property.\n\nPRODUCTS & SERVICES::Our collections cover living rooms, bedrooms, dining areas, offices, outdoor spaces and selected institutional needs. We also support custom enquiries for suitable sizes, colours and designs, together with product guidance, interior consultations, quotation support and practical advice for choosing pieces that work together.\n\nCRAFTSMANSHIP & QUALITY::We look for dependable timber, durable boards, quality fabrics, supportive foams, reliable hardware and finishes that complement everyday use. Each piece is considered for its construction, comfort, proportions and finish, while materials are sourced through trusted suppliers and makers so customers can make informed decisions about quality and care.\n\nCUSTOMER EXPERIENCE::We believe pricing should be explained clearly and agreed before an order is confirmed. Customers can discuss payment arrangements, delivery requirements and custom specifications with our team, while delivery and setup details are coordinated carefully for the furniture and location involved. After purchase, we remain available for care guidance, questions and support.\n\nTRUST & COMMUNITY::Our customers include homeowners, families, offices, hospitality spaces and people returning to us as their needs grow. We value every referral, conversation and completed project because trust is built through honest information, responsive communication and furniture that continues to serve the spaces it was chosen for.\n\nSTART YOUR SPACE::Visit us in Murang'a, browse the collection online or speak with our team about a product, custom idea or quotation. Call or WhatsApp +254 703 905971, or email luxuryfurnituremurangatown@gmail.com, and let us help you take the next step with confidence."
  },
  contact: { body: "Have a question about our furniture collections? Send us a message and let us know how we can help.", phone: "+254 703 905971", whatsapp: "+254 703 905971", email: "luxuryfurnituremurangatown@gmail.com", location: "Murang'a, Kenya" },
  faq: { title: "Frequently Asked Questions", body: "Find answers about products, orders, delivery and payments." },
  shipping: { title: "Shipping & Delivery", body: "Delivery arrangements and charges are confirmed with each customer before an order is finalized." },
  returns: { title: "Returns & Refunds", body: "Please contact the team with your order details so we can review your return or refund request." },
  privacy: { title: "Privacy Policy", body: "We use customer information only to provide services, process orders and communicate about enquiries." },
  terms: { title: "Terms & Conditions", body: "Product availability, pricing, delivery and payment terms are confirmed before an order is accepted." },
  social: { social_links: {} },
};

export function SiteContentProvider({ children }) {
  const [content, setContent] = useState(SITE_DEFAULTS);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const { data, error } = await supabase.from("site_content").select("*");
    if (error) {
      setLoading(false);
      return;
    }
    const next = { ...SITE_DEFAULTS };
    (data || []).forEach((row) => { next[row.page_key] = { ...(next[row.page_key] || {}), ...row, ...(row.metadata || {}) }; });
    setContent(next);
    setLoading(false);
  };

  useEffect(() => { refresh(); }, []);
  return <SiteContentContext.Provider value={{ content, loading, refresh }}>{children}</SiteContentContext.Provider>;
}

export function useSiteContent() {
  const context = useContext(SiteContentContext);
  if (!context) throw new Error("useSiteContent must be used inside SiteContentProvider");
  return context;
}
