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
  throw new Error("Enter a valid Kenyan M-Pesa number, for example 0712345678.");
}

function timestamp() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

async function darajaToken(baseUrl: string) {
  const credentials = btoa(`${Deno.env.get("MPESA_CONSUMER_KEY")}:${Deno.env.get("MPESA_CONSUMER_SECRET")}`);
  const response = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` },
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(data.errorMessage || "Unable to authenticate with M-Pesa.");
  return data.access_token as string;
}

async function handleCallback(
  payload: Record<string, unknown>,
  admin: ReturnType<typeof createClient>
) {
  const callback = (
    payload.Body as {
      stkCallback?: Record<string, unknown>;
    } | undefined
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
    (
      callback.CallbackMetadata as {
        Item?: Array<{
          Name: string;
          Value?: unknown;
        }>;
      } | undefined
    )?.Item || []
  ).reduce<Record<string, unknown>>((result, item) => {
    result[item.Name] = item.Value ?? null;
    return result;
  }, {});

  const { data: payment, error: lookupError } = await admin
    .from("payments")
    .select(
      "id, order_id, amount, method, status, checkout_request_id, customer_phone, transaction_reference"
    )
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
    console.log(
      "Duplicate or previously processed callback:",
      checkoutId,
      payment.status
    );

    return json({
      received: true,
      duplicate: true,
      status: payment.status,
    });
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

    if (updateError) {
      console.error("Failed payment update error:", updateError);
      return json({ error: "Unable to update payment" }, 500);
    }

    return json({
      received: true,
      processed: Boolean(updated),
    });
  }

  const receivedAmount = Number(metadata.Amount);
  const expectedAmount = Number(payment.amount);

  if (
    !Number.isFinite(receivedAmount) ||
    receivedAmount !== expectedAmount
  ) {
    console.error("M-Pesa amount mismatch:", {
      checkoutId,
      expectedAmount,
      receivedAmount,
    });

    return json({
      received: true,
      error: "Payment amount mismatch. Manual reconciliation required.",
    });
  }

  const receipt = String(metadata.MpesaReceiptNumber || "").trim();

  if (!receipt) {
    console.error("Successful callback missing receipt:", checkoutId);

    return json({
      received: true,
      error: "Missing M-Pesa receipt number.",
    });
  }

  if (metadata.PhoneNumber != null && payment.customer_phone) {
    try {
      const callbackPhone = normalizePhone(String(metadata.PhoneNumber));
      const originalPhone = normalizePhone(payment.customer_phone);

      if (callbackPhone !== originalPhone) {
        console.error("M-Pesa phone mismatch:", checkoutId);

        return json({
          received: true,
          error: "Phone number mismatch. Manual reconciliation required.",
        });
      }
    } catch (error) {
      console.error("Phone validation failed:", error);

      return json({
        received: true,
        error: "Invalid callback phone number.",
      });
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

    return json({
      error: "Unable to confirm payment. Callback retry required.",
    }, 500);
  }

  if (!updated) {
    console.log(
      "Payment was already processed by another callback:",
      checkoutId
    );

    return json({
      received: true,
      duplicate: true,
    });
  }

  console.log("M-Pesa payment successfully confirmed:", {
    checkoutId,
    receipt,
    amount: receivedAmount,
  });

  return json({
    received: true,
    success: true,
    paymentId: updated.id,
  });
}

async function initiate(payload: { orderId: string; phone: string; amount: number }, admin: ReturnType<typeof createClient>) {
  const phone = normalizePhone(payload.phone);
  const amount = Math.max(1, Math.round(Number(payload.amount) || 0));
  const { data: order, error: orderError } = await admin.from("orders").select("id,order_number,customer_name,customer_phone,total_amount,subtotal").eq("id", payload.orderId).single();
  if (orderError || !order) throw new Error("Order could not be found.");
  if (normalizePhone(order.customer_phone) !== phone) throw new Error("The M-Pesa number must match the order phone number.");
  const expectedAmount = Math.round(Number(order.total_amount ?? order.subtotal) || 0);
  if (expectedAmount !== amount) throw new Error("Payment amount does not match the order total.");

  const environment = Deno.env.get("MPESA_ENVIRONMENT") === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke";
  const token = await darajaToken(environment);
  const shortcode = Deno.env.get("MPESA_SHORTCODE");
  const passkey = Deno.env.get("MPESA_PASSKEY");
  const callbackUrl = Deno.env.get("MPESA_CALLBACK_URL");
  if (!shortcode || !passkey || !callbackUrl) throw new Error("M-Pesa server configuration is incomplete.");
  const time = timestamp();
  const password = btoa(`${shortcode}${passkey}${time}`);
  const response = await fetch(`${environment}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ BusinessShortCode: shortcode, Password: password, Timestamp: time, TransactionType: "CustomerPayBillOnline", Amount: amount, PartyA: phone, PartyB: shortcode, PhoneNumber: phone, CallBackURL: callbackUrl, AccountReference: order.order_number || order.id.slice(0, 12), TransactionDesc: "Luxury Furniture order payment" }),
  });
  const result = await response.json();
  if (!response.ok || result.ResponseCode !== "0") throw new Error(result.errorMessage || result.ResponseDescription || "M-Pesa could not start the payment prompt.");
  const { error: paymentError } = await admin.from("payments").insert({ order_id: order.id, customer_name: order.customer_name, customer_phone: phone, amount, method: "mpesa", checkout_request_id: result.CheckoutRequestID, merchant_request_id: result.MerchantRequestID, status: "pending", notes: "STK Push sent to customer." });
  if (paymentError) throw paymentError;
  return json({ success: true, checkoutRequestId: result.CheckoutRequestID, customerMessage: result.CustomerMessage || "Check your phone and enter your M-Pesa PIN." });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const payload = await request.json();
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (payload?.Body?.stkCallback) return await handleCallback(payload, admin);
    if (!payload?.orderId || !payload?.phone || !payload?.amount) return json({ error: "orderId, phone and amount are required." }, 400);
    return await initiate(payload, admin);
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : "Unable to process M-Pesa payment." }, 400);
  }
});
