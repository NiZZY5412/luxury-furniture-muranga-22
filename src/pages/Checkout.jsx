
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { supabase } from "../lib/supabase";
import MpesaPayment from "../components/MpesaPayment";
import {
  startMpesaPayment,
  queryMpesaPayment,
} from "../services/paymentService";
import { validateCheckoutCustomer } from "../lib/validation";
import "../styles/checkout.css";

const formatPrice = (value) =>
  `KSh ${Number(value || 0).toLocaleString("en-KE")}`;

export default function Checkout() {
  const { user, loading } = useAuth();
  const { items, subtotal, cartCount, clearCart } = useCart();

  const [customer, setCustomer] = useState({
    fullName: "",
    phone: "",
    email: "",
    county: "",
    town: "",
    address: "",
    instructions: "",
  });

  const [submittedOrder, setSubmittedOrder] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState("pending");
  const [receipt, setReceipt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");

  const handleChange = (event) =>
    setCustomer((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));

  // Start or retry payment for an existing order.
  const initiatePayment = async (order) => {
    setSubmitting(true);
    setError("");
    setPaymentMessage("");

    try {
      const payment = await startMpesaPayment({
        orderId: order.id,
        phone: customer.phone,
        amount: Number(order.total_amount),
      });

      if (payment?.status === "paid") {
        setPaymentStatus("paid");
        setPaymentMessage(payment.customerMessage || "Your order is fully paid.");
        return;
      }

      if (!payment?.checkoutRequestId) {
        throw new Error(
          payment?.customerMessage || "Safaricom did not return a payment reference."
        );
      }

      setSubmittedOrder((current) => ({
        ...current,
        checkoutRequestId: payment.checkoutRequestId,
        paymentId: payment.paymentId,
      }));

      setPaymentStatus("pending");
      setPaymentMessage(
        payment.customerMessage ||
          "Check your phone and enter your M-Pesa PIN."
      );
    } catch (paymentError) {
      setPaymentStatus("not_started");
      setError(
        paymentError.message ||
          "Unable to initiate payment. Your order has been saved."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const submitOrder = async (event) => {
    event.preventDefault();

    if (!items.length) return;

    const validationError = validateCheckoutCustomer(customer);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const { data: order, error: submitError } = await supabase.rpc(
        "create_customer_order",
        {
          p_items: items.map(({ product, quantity }) => ({
            product_id: product.id,
            quantity,
          })),
          p_customer_phone: customer.phone,
          p_delivery_county: customer.county,
          p_delivery_town: customer.town,
          p_delivery_address: customer.address,
          p_delivery_instructions: customer.instructions,
        }
      );

      if (submitError) throw submitError;

      if (!order?.order_id) {
        throw new Error("Order creation did not return an order reference.");
      }

      const savedOrder = {
        id: order.order_id,
        order_number: order.order_number,
        total_amount: order.total_amount,
        checkoutRequestId: null,
        paymentId: null,
      };

      // Save the order in the interface before starting payment.
      // This prevents customers creating duplicate orders if STK fails.
      setSubmittedOrder(savedOrder);
      setPaymentStatus("not_started");
      setReceipt("");
      setPaymentMessage("");
      clearCart();

      await initiatePayment(savedOrder);
    } catch (submitError) {
      setError(
        submitError.message || "Unable to create your order."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Automatically check payment status after STK Push.
  useEffect(() => {
    if (
      !submittedOrder?.checkoutRequestId ||
      paymentStatus !== "pending"
    ) {
      return;
    }

    let cancelled = false;
    let timer;
    let attempts = 0;

    const checkPayment = async () => {
      if (cancelled) return;

      if (attempts >= 18) {
        setChecking(false);
        setPaymentMessage(
          "Your payment is still awaiting confirmation. You can check again shortly."
        );
        return;
      }

      attempts += 1;
      setChecking(true);

      try {
        const result = await queryMpesaPayment({
          orderId: submittedOrder.id,
          checkoutRequestId: submittedOrder.checkoutRequestId,
        });

        if (cancelled) return;

        if (result.status === "paid") {
          setPaymentStatus("paid");
          setReceipt(result.receipt || "");
          setPaymentMessage(
            "Payment confirmed successfully. Thank you for shopping with us."
          );
          setChecking(false);
          return;
        }

        if (result.status === "failed") {
          setPaymentStatus("failed");
          setPaymentMessage(
            "The payment was unsuccessful. You can try again."
          );
          setChecking(false);
          return;
        }
      } catch (checkError) {
        console.error("Payment status check failed:", checkError);
      }

      if (!cancelled) {
        timer = setTimeout(checkPayment, 10000);
      }
    };

    timer = setTimeout(checkPayment, 8000);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    submittedOrder?.id,
    submittedOrder?.checkoutRequestId,
    paymentStatus,
  ]);

  const checkPaymentManually = async () => {
    if (!submittedOrder?.checkoutRequestId) return;

    setChecking(true);

    try {
      const result = await queryMpesaPayment({
        orderId: submittedOrder.id,
        checkoutRequestId: submittedOrder.checkoutRequestId,
      });

      if (result.status === "paid") {
        setPaymentStatus("paid");
        setReceipt(result.receipt || "");
        setPaymentMessage("Your payment has been confirmed.");
      } else if (result.status === "failed") {
        setPaymentStatus("failed");
        setPaymentMessage("Payment failed. You can try again.");
      } else {
        setPaymentMessage(
          "Payment is still awaiting Safaricom confirmation."
        );
      }
    } catch (checkError) {
      setError(checkError.message || "Unable to check payment status.");
    } finally {
      setChecking(false);
    }
  };

  if (loading) {
    return <main className="checkout-page">Loading account...</main>;
  }

  if (!user) {
    return (
      <main className="checkout-page">
        <div className="checkout-empty">
          <h1>Sign in to place your order</h1>
          <p>Create a customer account or log in to continue.</p>
          <a href="/account" className="checkout-button">
            Log In / Create Account
          </a>
        </div>
      </main>
    );
  }

  if (items.length === 0 && !submittedOrder) {
    return (
      <main className="checkout-page">
        <div className="checkout-empty">
          <div className="empty-icon">♧</div>
          <h1>Your shopping bag is empty</h1>
          <p>Add furniture to your shopping bag before proceeding.</p>
          <a href="/shop" className="checkout-button">
            Explore Furniture →
          </a>
        </div>
      </main>
    );
  }

  // Order confirmation and payment tracking.
  if (submittedOrder) {
    const statusLabels = {
      paid: "PAYMENT CONFIRMED",
      pending: "AWAITING M-PESA CONFIRMATION",
      failed: "PAYMENT UNSUCCESSFUL",
      not_started: "PAYMENT NOT STARTED",
    };

    return (
      <main className="checkout-page">
        <section className="checkout-review">
          <div className="checkout-success">
            {paymentStatus === "paid"
              ? "✓"
              : paymentStatus === "failed"
                ? "!"
                : "…"}
          </div>

          <span>{statusLabels[paymentStatus]}</span>

          <h1>
            Thank You, <em>{customer.fullName.split(" ")[0]}</em>
          </h1>

          <p>
            {paymentMessage ||
              "Your order has been saved successfully."}
          </p>

          {error && (
            <div className="checkout-error" role="alert">
              {error}
            </div>
          )}

          <div className="review-information">
            <h3>Order reference</h3>
            <p className="checkout-order-reference">
              {submittedOrder.order_number || submittedOrder.id}
            </p>

            <h3>Payment method</h3>
            <p>M-Pesa STK Push</p>

            <h3>Payment status</h3>
            <p>
              {paymentStatus === "paid"
                ? "Paid"
                : paymentStatus === "failed"
                  ? "Failed"
                  : paymentStatus === "not_started"
                    ? "Not initiated"
                    : "Pending confirmation"}
            </p>

            {receipt && (
              <>
                <h3>M-Pesa receipt number</h3>
                <p className="checkout-order-reference">{receipt}</p>
              </>
            )}

            <h3>Delivery information</h3>
            <p>{customer.address}</p>
            <p>
              {customer.town}, {customer.county}
            </p>
          </div>

          <div className="review-total">
            <span>Order total</span>
            <strong>
              {formatPrice(submittedOrder.total_amount)}
            </strong>
          </div>

          {paymentStatus === "paid" && (
            <p className="checkout-disclaimer">
              Your M-Pesa payment has been confirmed. Thank you for choosing
              Luxury Furniture Murang'a.
            </p>
          )}

          {paymentStatus === "pending" && (
            <>
              <p className="checkout-disclaimer">
                Do not make another payment while this request is pending.
                Safaricom confirmation may take a little time.
              </p>

              <button
                type="button"
                className="checkout-submit"
                disabled={checking}
                onClick={checkPaymentManually}
              >
                {checking ? "Checking..." : "Check Payment Status"}
              </button>
            </>
          )}

          {(paymentStatus === "failed" ||
            paymentStatus === "not_started") && (
            <button
              type="button"
              className="checkout-submit"
              disabled={submitting}
              onClick={() => initiatePayment(submittedOrder)}
            >
              {submitting ? "Sending prompt..." : "Retry M-Pesa Payment"}
            </button>
          )}

          <div className="review-actions">
            <a href="/shop" className="checkout-secondary">
              Continue Shopping
            </a>
            <a href="/" className="checkout-secondary">
              Back to Home
            </a>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="checkout-page">
      <div className="checkout-container">
        <div className="checkout-heading">
          <span>ALMOST THERE</span>
          <h1>
            Complete Your <em>Details</em>
          </h1>
          <p>
            Enter your details and we will send a secure M-Pesa payment prompt
            to your phone.
          </p>
        </div>

        {error && (
          <div className="checkout-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={submitOrder}>
          <div className="checkout-layout">
            <div className="checkout-form">
              <section className="checkout-section">
                <div className="checkout-section-heading">
                  <span className="checkout-section-icon">◉</span>
                  <div>
                    <h2>Customer Information</h2>
                    <p>Your contact details</p>
                  </div>
                </div>

                <Field
                  label="Full name *"
                  name="fullName"
                  value={customer.fullName}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  required
                  minLength="2"
                  maxLength="80"
                  pattern="[A-Za-zÀ-ÖØ-öø-ÿ .'-]{2,80}"
                />

                <Field
                  label="M-Pesa phone number *"
                  name="phone"
                  type="tel"
                  value={customer.phone}
                  onChange={handleChange}
                  placeholder="0712 345 678"
                  required
                  pattern="[0-9+\- ]{9,20}"
                  maxLength="20"
                />

                <Field
                  label="Email address (optional)"
                  name="email"
                  type="email"
                  value={customer.email}
                  onChange={handleChange}
                  placeholder="Enter your email"
                  maxLength="160"
                />
              </section>

              <section className="checkout-section">
                <div className="checkout-section-heading">
                  <span className="checkout-section-icon">⌖</span>
                  <div>
                    <h2>Delivery Information</h2>
                    <p>Where should we deliver your furniture?</p>
                  </div>
                </div>

                <Field
                  label="County *"
                  name="county"
                  value={customer.county}
                  onChange={handleChange}
                  placeholder="Enter your county"
                  required
                  minLength="2"
                  maxLength="80"
                />

                <Field
                  label="Town / Area *"
                  name="town"
                  value={customer.town}
                  onChange={handleChange}
                  placeholder="Enter your town or area"
                  required
                  minLength="2"
                  maxLength="100"
                />

                <Field
                  label="Delivery address *"
                  name="address"
                  value={customer.address}
                  onChange={handleChange}
                  placeholder="Enter your estate, street, building or delivery location"
                  required
                  textarea
                  minLength="5"
                  maxLength="240"
                />

                <Field
                  label="Additional delivery instructions"
                  name="instructions"
                  value={customer.instructions}
                  onChange={handleChange}
                  placeholder="Any additional information for delivery?"
                  textarea
                  maxLength="500"
                />
              </section>

              <section className="checkout-section">
                <div className="checkout-section-heading">
                  <span className="checkout-section-icon">KES</span>
                  <div>
                    <h2>M-Pesa Payment</h2>
                    <p>
                      A secure STK Push will appear on the phone number above.
                    </p>
                  </div>
                </div>

                <MpesaPayment phone={customer.phone} amount={subtotal} />
              </section>
            </div>

            <OrderSummary
              items={items}
              cartCount={cartCount}
              subtotal={subtotal}
              submitting={submitting}
            />
          </div>
        </form>
      </div>
    </main>
  );
}

function Field({
  label,
  name,
  value,
  onChange,
  placeholder,
  textarea,
  ...props
}) {
  return (
    <div className="checkout-field">
      <label htmlFor={name}>{label}</label>

      {textarea ? (
        <textarea
          id={name}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          rows={3}
          {...props}
        />
      ) : (
        <input
          id={name}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          {...props}
        />
      )}
    </div>
  );
}

function OrderSummary({ items, cartCount, subtotal, submitting }) {
  return (
    <aside className="checkout-summary">
      <h2>Your Order</h2>
      <span className="checkout-item-count">{cartCount} item(s)</span>

      <div className="checkout-products">
        {items.map(({ product, quantity }) => (
          <div className="checkout-product" key={product.id}>
            {(product.images?.[0] || product.image) && (
              <img
                src={product.images?.[0] || product.image}
                alt={product.name}
              />
            )}

            <div>
              <h3>{product.name}</h3>
              <span>Quantity: {quantity}</span>
              <strong>
                {formatPrice(Number(product.price) * quantity)}
              </strong>
            </div>
          </div>
        ))}
      </div>

      <div className="checkout-summary-divider" />

      <div className="checkout-summary-row">
        <span>Subtotal</span>
        <strong>{formatPrice(subtotal)}</strong>
      </div>

      <div className="checkout-summary-row">
        <span>Delivery</span>
        <span>To be confirmed</span>
      </div>

      <div className="checkout-summary-divider" />

      <div className="checkout-summary-total">
        <span>Order total</span>
        <strong>{formatPrice(subtotal)}</strong>
      </div>

      <p className="checkout-summary-note">
        No delivery fee, tax or discount has been added without confirmed
        business information.
      </p>

      <button type="submit" className="checkout-submit" disabled={submitting}>
        {submitting ? "Sending M-Pesa prompt..." : "Pay with M-Pesa →"}
      </button>

      <a href="/cart" className="checkout-back">
        ← Back to Cart
      </a>
    </aside>
  );
}
