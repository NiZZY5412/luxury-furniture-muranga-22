import { supabase } from "../lib/supabase";

const allowedMethods = ["cash", "bank_transfer", "card"];

export function createPaymentRequestId() {
  return crypto.randomUUID();
}

export async function recordManualPayment({
  orderId,
  amount,
  method,
  reference = "",
  notes = "",
  requestId,
}) {
  const paymentAmount = Number(amount);

  if (!orderId) throw new Error("An order is required.");
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    throw new Error("Enter a valid payment amount.");
  }
  if (!allowedMethods.includes(method)) {
    throw new Error("Invalid manual payment method.");
  }
  if (!requestId) throw new Error("Payment request ID is required.");

  const { data, error } = await supabase.rpc("record_manual_payment", {
    p_order_id: orderId,
    p_amount: paymentAmount,
    p_method: method,
    p_request_id: requestId,
    p_reference: reference.trim() || null,
    p_notes: notes.trim() || null,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function reverseManualPayment({ paymentId, reason }) {
  if (!paymentId) throw new Error("Payment ID is required.");
  if (!reason || reason.trim().length < 5) {
    throw new Error("Please provide a valid reversal reason.");
  }

  const { data, error } = await supabase.rpc("reverse_manual_payment", {
    p_payment_id: paymentId,
    p_reason: reason.trim(),
  });

  if (error) throw new Error(error.message);
  return data;
}
