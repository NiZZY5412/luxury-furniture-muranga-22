
import { createClient } from "@supabase/supabase-js";

declare const Deno: {
  env: {
    get(name: string): string | undefined;
  };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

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

// Normalize Kenyan M-Pesa phone numbers.
function normalizePhone(value: string): string {
  const digits = String(value || "").replace(/\D/g, "");

  if (digits.startsWith("254") && digits.length === 12) {
    return digits;
  }

  if (digits.startsWith("0") && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }

  if (digits.startsWith("7") && digits.length === 9) {
    return `254${digits}`;
  }

  throw new Error("Enter a valid Kenyan M-Pesa phone number.");
}

// Generate timestamp using Kenya time.
function getKenyaTimestamp(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value || "";

  return (
    `${value("year")}${value("month")}${value("day")}` +
    `${value("hour")}${value("minute")}${value("second")}`
  );
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  try {
    // 1. Authenticate customer.
    const authorization = request.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return json({
        error: "Please log in before making payment.",
      }, 401);
    }

    const accessToken = authorization.replace("Bearer ", "");

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceKey) {
      throw new Error("Supabase payment configuration is incomplete.");
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });

    const { data: authData, error: authError } =
      await authClient.auth.getUser();

    if (authError || !authData.user) {
      return json({
        error: "Your session is invalid. Please log in again.",
      }, 401);
    }

    const user = authData.user;
    const admin = createClient(supabaseUrl, serviceKey);

    // 2. Validate order reference.
    const body = await request.json();
    const orderId = String(body.orderId || "").trim();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        .test(orderId)
    ) {
      return json({ error: "Invalid order reference." }, 400);
    }

    // 3. Verify order ownership.
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select(
        "id, customer_id, customer_phone, order_number, total_amount, payment_status, status"
      )
      .eq("id", orderId)
      .eq("customer_id", user.id)
      .maybeSingle();

    if (orderError) {
      console.error("Order lookup failed:", orderError);
      throw new Error("Unable to verify your order.");
    }

    if (!order) {
      return json({
        error: "Order not found or access denied.",
      }, 404);
    }

    if (!["pending", "confirmed"].includes(order.status)) {
      return json({
        error: "This order is not available for payment.",
      }, 400);
    }

    // 4. Calculate outstanding order balance.
    const total = Number(order.total_amount);

    if (!Number.isFinite(total) || total <= 0) {
      return json({ error: "Invalid order amount." }, 400);
    }

    const { data: previousPayments, error: paymentsError } =
      await admin
        .from("payments")
        .select("amount, status, created_at")
        .eq("order_id", orderId);

    if (paymentsError) {
      console.error("Payment history lookup failed:", paymentsError);
      throw new Error("Unable to verify payment history.");
    }

    const paidAmount = (previousPayments || [])
      .filter((payment) => payment.status === "paid")
      .reduce(
        (sum, payment) => sum + Number(payment.amount),
        0
      );

    const outstanding = Math.max(0, total - paidAmount);

    if (outstanding <= 0) {
      return json({
        success: true,
        status: "paid",
        customerMessage: "This order has already been fully paid.",
      });
    }

    // 5. Prevent duplicate pending STK requests.
    const fiveMinutesAgo = new Date(
      Date.now() - 5 * 60 * 1000
    ).toISOString();

    const { data: recentPending, error: pendingError } =
      await admin
        .from("payments")
        .select("id")
        .eq("order_id", orderId)
        .eq("method", "mpesa")
        .eq("status", "pending")
        .gte("created_at", fiveMinutesAgo)
        .limit(1);

    if (pendingError) throw pendingError;

    if (recentPending && recentPending.length > 0) {
      return json({
        error:
          "A payment request is already pending. Please check your phone or wait before trying again.",
      }, 409);
    }

    // 6. Verify payment phone number.
    const phone = normalizePhone(
      String(body.phone || order.customer_phone || "")
    );

    if (
      order.customer_phone &&
      phone !== normalizePhone(order.customer_phone)
    ) {
      return json({
        error:
          "The payment phone number must match your order phone number.",
      }, 400);
    }

    // Safaricom STK Push uses whole KES amounts.
    const amount = Math.ceil(outstanding);

    // 7. Load Daraja configuration.
    const environment = Deno.env.get("MPESA_ENVIRONMENT");
    const shortcode = Deno.env.get("MPESA_SHORTCODE");
    const partyB = Deno.env.get("MPESA_PARTYB") || shortcode;
    const consumerKey = Deno.env.get("MPESA_CONSUMER_KEY");
    const consumerSecret = Deno.env.get("MPESA_CONSUMER_SECRET");
    const passkey = Deno.env.get("MPESA_PASSKEY");
    const callbackUrl = Deno.env.get("MPESA_CALLBACK_URL");

    if (
      !shortcode ||
      !partyB ||
      !consumerKey ||
      !consumerSecret ||
      !passkey ||
      !callbackUrl ||
      !["sandbox", "production"].includes(environment || "")
    ) {
      throw new Error("M-Pesa configuration is incomplete.");
    }

    const baseUrl =
      environment === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke";

    // 8. Authenticate with Daraja.
    const credentials = btoa(
      `${consumerKey}:${consumerSecret}`
    );

    const tokenResponse = await fetch(
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: {
          Authorization: `Basic ${credentials}`,
        },
      }
    );

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error("Daraja authentication failed:", tokenData);
      throw new Error("Unable to authenticate with Safaricom.");
    }

    // 9. Generate STK password.
    const timestamp = getKenyaTimestamp();

    const password = btoa(
      `${shortcode}${passkey}${timestamp}`
    );

    // 10. Create pending payment record.
    const { data: payment, error: insertError } =
      await admin
        .from("payments")
        .insert({
          order_id: orderId,
          customer_name:
            user.user_metadata?.full_name || order.customer_id,
          customer_phone: phone,
          amount,
          method: "mpesa",
          status: "pending",
          metadata: {
            source: "website_checkout",
            environment,
            order_number: order.order_number,
          },
        })
        .select("id")
        .single();

    if (insertError) {
      console.error("Payment record creation failed:", insertError);
      throw new Error("Unable to create payment record.");
    }

    // 11. Prepare STK Push request.
    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: amount,
      PartyA: phone,
      PartyB: partyB,
      PhoneNumber: phone,
      CallBackURL: callbackUrl,
      AccountReference: String(
        order.order_number || orderId
      ).slice(0, 12),
      TransactionDesc: "Order Payment",
    };

    console.log("Initiating M-Pesa STK Push:", {
      orderId,
      amount,
      environment,
      shortcode,
      partyB,
    });

    // 12. Send request to Safaricom.
    const stkResponse = await fetch(
      `${baseUrl}/mpesa/stkpush/v1/processrequest`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(stkPayload),
      }
    );

    const stkResult = await stkResponse.json();

    // 13. Handle Safaricom rejection.
    if (
      !stkResponse.ok ||
      String(stkResult.ResponseCode) !== "0" ||
      !stkResult.CheckoutRequestID
    ) {
      console.error("STK Push rejected:", stkResult);

      await admin
        .from("payments")
        .update({
          status: "failed",
          result_code: String(
            stkResult.errorCode ||
            stkResult.ResponseCode ||
            "STK_ERROR"
          ),
          result_description: String(
            stkResult.errorMessage ||
            stkResult.ResponseDescription ||
            "Safaricom rejected the payment request."
          ),
          updated_at: new Date().toISOString(),
        })
        .eq("id", payment.id);

      throw new Error(
        stkResult.errorMessage ||
        stkResult.ResponseDescription ||
        "Safaricom could not initiate your payment."
      );
    }

    // 14. Save Safaricom transaction identifiers.
    const { error: updateError } = await admin
      .from("payments")
      .update({
        checkout_request_id: stkResult.CheckoutRequestID,
        merchant_request_id:
          stkResult.MerchantRequestID || null,
        updated_at: new Date().toISOString(),
        metadata: {
          source: "website_checkout",
          environment,
          order_number: order.order_number,
          merchant_request_id:
            stkResult.MerchantRequestID || null,
        },
      })
      .eq("id", payment.id);

    if (updateError) {
      console.error("Payment reference update failed:", updateError);

      throw new Error(
        "Payment was initiated, but its reference could not be saved. Contact the store before retrying."
      );
    }

    // 15. Return successful response to website.
    console.log("M-PESA STK PUSH INITIATED:", {
      paymentId: payment.id,
      orderId,
      checkoutRequestId: stkResult.CheckoutRequestID,
      amount,
    });

    return json({
      success: true,
      paymentId: payment.id,
      checkoutRequestId: stkResult.CheckoutRequestID,
      merchantRequestId: stkResult.MerchantRequestID,
      customerMessage:
        `An M-Pesa payment prompt for KSh ${amount.toLocaleString("en-KE")} has been sent to ${phone}. Enter your M-Pesa PIN to complete payment.`,
    });

  } catch (error) {
    console.error("M-Pesa STK Push error:", error);

    return json({
      error:
        error instanceof Error
          ? error.message
          : "Unable to initiate M-Pesa payment.",
    }, 400);
  }
});
