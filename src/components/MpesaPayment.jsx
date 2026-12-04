export default function MpesaPayment({ phone, amount, message }) {
  return <div className="checkout-payment-confirmation">
    <strong>Pay securely with M-Pesa</strong>
    <span>{message || `An STK Push will be sent to ${phone || "your M-Pesa number"}.`}</span>
    <b>Amount: KSh {Number(amount || 0).toLocaleString("en-KE")}</b>
    <small>Your order is marked paid only after Safaricom confirms the transaction.</small>
  </div>;
}
