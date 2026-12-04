import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

function normalizePhone(value: string) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("254") && digits.length === 12) return digits;
  if (digits.startsWith("0") && digits.length === 10) return `254${digits.slice(1)}`;
  if (digits.startsWith("7") && digits.length === 9) return `254${digits}`;
  throw new Error("Invalid Kenyan M-Pesa phone number.");
}

async function handleCallback(
  payload: Record<string, unknown>,
  admin: ReturnType<typeof createClient>
) {
  const callback = (
    payload.Body as { stkCallback?: Record<string, unknown> } | undefined
  )?.stkCallback;

  if (!callback?.CheckoutRequestID) {
    console.warn("M-Pesa callback missing CheckoutRequestID");
    return json({ received: true });
  }

  const checkoutId = String(callback.CheckoutRequestID);
  const resultCode = Number(callback.ResultCode);

  if (!Number.isFinite(resultCode)) {
    console.error("Invalid M-Pesa callback result code");
    return json({ received: true });
  }

  const metadata = (
    (callback.CallbackMetadata as {
      Item?: Array<{ Name: string; Value?: unknown }>;
    } | undefined)?.Item || []
  ).reduce<Record<string, unknown>>((result, item) => {
    result[item.Name] = item.Value ?? null;
    return result;
  }, {});

  const { data: payment, error: lookupError } = await admin
    .from("payments")
    .select("id, order_id, amount, method, status, checkout_request_id, customer_phone, transaction_reference")
    .eq("checkout_request_id", checkoutId)
    .maybeSingle();

  if (lookupError) {
    console.error("Payment lookup failed:", lookupError);
    return json({ error: "Payment lookup failed" }, 500);
  }

  if (!payment) {
    console.error("Unknown M-Pesa CheckoutRequestID:", checkoutId);
    return json({ received: true });
  }

  if (payment.method !== "mpesa") {
    console.error("Callback does not belong to an M-Pesa payment:", checkoutId);
    return json({ received: true });
  }

  if (payment.status !== "pending") {
    return json({ received: true, duplicate: true, status: payment.status });
  }

  const now = new Date().toISOString();

  if (resultCode !== 0) {
    const { data: updated, error: updateError } = await admin
      .from("payments")
      .update({
        status: "failed",
        result_code: String(resultCode),
        result_description: String(callback.ResultDesc || ""),
        metadata,
        updated_at: now,
      })
      .eq("id", payment.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (updateError) return json({ error: "Unable to update payment" }, 500);
    return json({ received: true, processed: Boolean(updated) });
  }

  const receivedAmount = Number(metadata.Amount);
  const expectedAmount = Number(payment.amount);
  if (!Number.isFinite(receivedAmount) || receivedAmount !== expectedAmount) {
    console.error("M-Pesa amount mismatch:", { checkoutId, expectedAmount, receivedAmount });
    return json({ received: true, error: "Payment amount mismatch. Manual reconciliation required." });
  }

  const receipt = String(metadata.MpesaReceiptNumber || "").trim();
  if (!receipt) return json({ received: true, error: "Missing M-Pesa receipt number." });

  if (metadata.PhoneNumber != null && payment.customer_phone) {
    try {
      if (normalizePhone(String(metadata.PhoneNumber)) !== normalizePhone(payment.customer_phone)) {
        return json({ received: true, error: "Phone number mismatch. Manual reconciliation required." });
      }
    } catch (error) {
      console.error("Phone validation failed:", error);
      return json({ received: true, error: "Invalid callback phone number." });
    }
  }

  const { data: updated, error: updateError } = await admin
    .from("payments")
    .update({
      status: "paid",
      transaction_reference: receipt,
      payment_date: now,
      paid_at: now,
      result_code: "0",
      result_description: String(callback.ResultDesc || ""),
      metadata,
      updated_at: now,
    })
    .eq("id", payment.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (updateError) {
    console.error("Successful payment update failed:", updateError);
    return json({ error: "Unable to confirm payment. Callback retry required." }, 500);
  }

  if (!updated) return json({ received: true, duplicate: true });

  console.log("M-Pesa payment successfully confirmed:", {
    checkoutId,
    receipt,
    amount: receivedAmount,
  });

  return json({ received: true, success: true, paymentId: updated.id });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const payload = await request.json();
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    return await handleCallback(payload, admin);
  } catch (error) {
    console.error("M-Pesa callback handler failed:", error);
    return json({ received: true }, 200);
  }
});
