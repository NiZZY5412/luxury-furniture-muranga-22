import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import "../styles/reviews.css";

export default function ProductReviews({ productId }) {
  const { user } = useAuth();
  const [reviews, setReviews] = useState([]);
  const [form, setForm] = useState({ rating: 5, title: "", body: "" });
  const [message, setMessage] = useState("");

  const load = async () => {
    const { data } = await supabase.from("reviews").select("id, reviewer_name, rating, title, body, created_at, verified_purchase").eq("product_id", productId).eq("status", "approved").order("created_at", { ascending: false });
    setReviews(data || []);
  };
  useEffect(() => { load(); }, [productId]);
  const submit = async (event) => {
    event.preventDefault(); setMessage("");
    if (!user) { setMessage("Please sign in to submit a review."); return; }
    const { error } = await supabase.from("reviews").insert({ product_id: productId, user_id: user.id, reviewer_name: user.user_metadata?.full_name || user.email?.split("@")[0] || "Customer", rating: Number(form.rating), title: form.title.trim(), body: form.body.trim(), status: "pending", verified_purchase: false });
    if (error) { setMessage(error.message); return; }
    setForm({ rating: 5, title: "", body: "" }); setMessage("Thank you. Your review is awaiting moderation.");
  };
  const average = reviews.length ? reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviews.length : 0;
  return <section className="reviews-section"><div className="reviews-heading"><div><span className="reviews-eyebrow">CUSTOMER FEEDBACK</span><h2>Reviews & <em>Testimonials</em></h2></div><div className="reviews-summary"><strong>{average ? average.toFixed(1) : "—"}</strong><span>{[1, 2, 3, 4, 5].map((star) => <Star key={star} size={15} fill={star <= Math.round(average) ? "currentColor" : "none"} />)}</span><small>{reviews.length} approved review{reviews.length === 1 ? "" : "s"}</small></div></div>{reviews.length ? <div className="reviews-grid">{reviews.map((review) => <article className="review-card" key={review.id}><div className="review-stars">{[1, 2, 3, 4, 5].map((star) => <Star key={star} size={15} fill={star <= review.rating ? "currentColor" : "none"} />)}</div><h3>{review.title || "Customer review"}</h3><p>{review.body}</p><footer><strong>{review.reviewer_name}</strong>{review.verified_purchase && <span>Verified purchase</span>}</footer></article>)}</div> : <p className="reviews-empty">Reviews from verified customers will appear here after approval.</p>}<form className="review-form" onSubmit={submit}><h3>Share your experience</h3><div className="review-form-row"><label>Rating<select value={form.rating} onChange={(event) => setForm({ ...form, rating: event.target.value })}>{[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} stars</option>)}</select></label><label>Review title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label></div><label>Your review<textarea rows={4} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} required /></label><button type="submit">Submit for review</button>{message && <p className="review-message">{message}</p>}</form></section>;
}
