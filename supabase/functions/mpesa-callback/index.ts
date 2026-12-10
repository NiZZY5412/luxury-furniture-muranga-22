
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

function normalizePhone(value: string): string {
  const digits = String(value || "").replace(/\D/g, "");

  if (digits.startsWith("254") && digits.length === 12) return digits;

  if (digits.startsWith("0") && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }

  if (digits.startsWith("7") && digits.length === 9) {
    return `254${digits}`;
  }

  throw new Error("Invalid Kenyan phone number.");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceKey) {
      throw new Error("Supabase configuration is missing.");
    }

    const admin = createClient(supabaseUrl, serviceKey);

    const payload = await request.json();
    const callback = payload?.Body?.stkCallback;

    if (!callback?.CheckoutRequestID) {
      console.error("Missing CheckoutRequestID:", payload);
      return json({ received: true });
    }

    const checkoutId = String(callback.CheckoutRequestID);
    const resultCode = Number(callback.ResultCode);

    if (!Number.isFinite(resultCode)) {
      console.error("Invalid Safaricom result code:", callback);
      return json({ received: true });
    }

    // Extract Safaricom callback metadata.
    const items = callback.CallbackMetadata?.Item || [];
    const metadata: Record<string, unknown> = {};

    for (const item of items) {
      if (item?.Name) {
        metadata[item.Name] = item.Value ?? null;
      }
    }

    console.log("Received M-Pesa callback:", {
      checkoutId,
      resultCode,
      description: callback.ResultDesc,
    });

    // Find the payment.
    // Safaricom may callback before the STK function
    // finishes saving CheckoutRequestID.
    let payment: {
      id: string;
      order_id: string | null;
      amount: number;
      method: string;
      status: string;
      customer_phone: string | null;
      checkout_request_id: string;
    } | null = null;

    for (let attempt = 0; attempt < 10; attempt++) {
      const { data, error } = await admin
        .from("payments")
        .select(`
          id,
          order_id,
          amount,
          method,
          status,
          customer_phone,
          checkout_request_id
        `)
        .eq("checkout_request_id", checkoutId)
        .maybeSingle();

      if (error) {
        console.error("Payment lookup failed:", error);
        return json({ error: "Payment lookup failed." }, 500);
      }

      payment = data;

      if (payment) break;

      if (attempt < 9) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    if (!payment) {
      console.error(
        "Payment not found after callback lookup retries:",
        checkoutId
      );

      // Return an error so the callback is not silently
      // acknowledged as successfully processed.
      return json({
        received: false,
        error: "Payment reference not found. Reconciliation required.",
        checkoutRequestId: checkoutId,
      }, 500);
    }

    if (payment.method !== "mpesa") {
      console.error("Invalid payment method:", payment.id);
      return json({ received: true });
    }

    // Prevent duplicate callback processing.
    if (payment.status !== "pending") {
      console.log("Duplicate callback ignored:", payment.id);

      return json({
        received: true,
        duplicate: true,
        status: payment.status,
      });
    }

    const now = new Date().toISOString();

    // Handle failed and cancelled payments.
    if (resultCode !== 0) {
      const { data: updated, error } = await admin
        .from("payments")
        .update({
          status: "failed",
          result_code: String(resultCode),
          result_description: String(
            callback.ResultDesc || "Payment failed."
          ),
          metadata,
          updated_at: now,
        })
        .eq("id", payment.id)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();

      if (error) {
        console.error("Failed payment update error:", error);
        return json({ error: "Unable to update payment." }, 500);
      }

      console.log("M-Pesa payment failed:", {
        paymentId: payment.id,
        resultCode,
      });

      return json({
        received: true,
        success: false,
        processed: Boolean(updated),
      });
    }

    // Validate the amount received.
    const receivedAmount = Number(metadata.Amount);
    const expectedAmount = Number(payment.amount);

    if (
      !Number.isFinite(receivedAmount) ||
      receivedAmount !== expectedAmount
    ) {
      console.error("Payment amount mismatch:", {
        checkoutId,
        receivedAmount,
        expectedAmount,
      });

      return json({
        received: true,
        error: "Payment amount mismatch. Manual reconciliation required.",
      });
    }

    // Require a Safaricom receipt number.
    const receipt = String(
      metadata.MpesaReceiptNumber || ""
    ).trim();

    if (!receipt) {
      console.error("Missing Safaricom receipt:", checkoutId);

      return json({
        received: true,
        error: "Missing M-Pesa receipt number.",
      });
    }

    // Verify the paying phone number.
    if (metadata.PhoneNumber != null && payment.customer_phone) {
      try {
        const receivedPhone = normalizePhone(
          String(metadata.PhoneNumber)
        );

        const expectedPhone = normalizePhone(
          payment.customer_phone
        );

        if (receivedPhone !== expectedPhone) {
          console.error("Payment phone mismatch:", checkoutId);

          return json({
            received: true,
            error: "Phone mismatch. Manual reconciliation required.",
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

    // Confirm payment only once.
    // The database trigger should recalculate order totals.
    const { data: updated, error: updateError } = await admin
      .from("payments")
      .update({
        status: "paid",
        transaction_reference: receipt,
        payment_date: now,
        paid_at: now,
        result_code: "0",
        result_description: String(
          callback.ResultDesc || "Payment successful."
        ),
        metadata,
        updated_at: now,
      })
      .eq("id", payment.id)
      .eq("status", "pending")
      .select("id, order_id, amount, transaction_reference")
      .maybeSingle();

    if (updateError) {
      console.error("Successful payment update failed:", updateError);

      return json({
        error: "Unable to confirm payment. Reconciliation required.",
      }, 500);
    }

    if (!updated) {
      return json({
        received: true,
        duplicate: true,
      });
    }

    console.log("M-PESA PAYMENT SUCCESSFULLY CONFIRMED:", {
      paymentId: updated.id,
      orderId: updated.order_id,
      amount: updated.amount,
      receipt: updated.transaction_reference,
    });

    return json({
      received: true,
      success: true,
      paymentId: updated.id,
      receipt,
    });

  } catch (error) {
    console.error("M-Pesa callback error:", error);

    return json({
      error: "Callback processing failed.",
    }, 500);
  }
});
