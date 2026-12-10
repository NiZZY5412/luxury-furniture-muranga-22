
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

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  try {
    const authorization = request.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return json({ error: "Authentication required." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
    });

    const { data: authData, error: authError } =
      await authClient.auth.getUser();

    if (authError || !authData.user) {
      return json({ error: "Invalid customer session." }, 401);
    }

    const user = authData.user;
    const admin = createClient(supabaseUrl, serviceKey);

    const { orderId, checkoutRequestId } = await request.json();

    if (!orderId || !checkoutRequestId) {
      return json({
        error: "Order ID and checkout request ID are required.",
      }, 400);
    }

    // Verify order ownership.
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("id, customer_id, total_amount")
      .eq("id", orderId)
      .eq("customer_id", user.id)
      .maybeSingle();

    if (orderError || !order) {
      return json({ error: "Order not found or access denied." }, 404);
    }

    // Find the matching M-Pesa payment.
    const { data: payment, error: paymentError } = await admin
      .from("payments")
      .select("id, order_id, amount, status, checkout_request_id, transaction_reference")
      .eq("order_id", orderId)
      .eq("checkout_request_id", checkoutRequestId)
      .eq("method", "mpesa")
      .maybeSingle();

    if (paymentError || !payment) {
      return json({ error: "Payment request not found." }, 404);
    }

    if (payment.status !== "pending") {
      return json({
        status: payment.status,
        receipt: payment.transaction_reference,
      });
    }

    const environment = Deno.env.get("MPESA_ENVIRONMENT");
    const shortcode = Deno.env.get("MPESA_SHORTCODE");
    const passkey = Deno.env.get("MPESA_PASSKEY");
    const consumerKey = Deno.env.get("MPESA_CONSUMER_KEY");
    const consumerSecret = Deno.env.get("MPESA_CONSUMER_SECRET");

    if (
      !shortcode ||
      !passkey ||
      !consumerKey ||
      !consumerSecret ||
      !["sandbox", "production"].includes(environment || "")
    ) {
      throw new Error("M-Pesa configuration is incomplete.");
    }

    const baseUrl =
      environment === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke";

    // Authenticate with Daraja.
    const credentials = btoa(`${consumerKey}:${consumerSecret}`);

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
      throw new Error("Unable to authenticate with Safaricom.");
    }

    // Generate Nairobi timestamp.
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

    const get = (type: string) =>
      parts.find((part) => part.type === type)?.value || "";

    const timestamp =
      `${get("year")}${get("month")}${get("day")}` +
      `${get("hour")}${get("minute")}${get("second")}`;

    const queryResponse = await fetch(
      `${baseUrl}/mpesa/stkpushquery/v1/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          BusinessShortCode: shortcode,
          Password: btoa(`${shortcode}${passkey}${timestamp}`),
          Timestamp: timestamp,
          CheckoutRequestID: checkoutRequestId,
        }),
      }
    );

    const result = await queryResponse.json();

    if (!queryResponse.ok) {
      console.error("Daraja query failed:", result);
      throw new Error("Unable to retrieve payment status from Safaricom.");
    }

    // Safaricom query results are not used alone to mark
    // payments as paid. The verified callback must do that.
    const { data: latestPayment, error: latestError } = await admin
      .from("payments")
      .select("status, transaction_reference")
      .eq("id", payment.id)
      .single();

    if (latestError) throw latestError;

    return json({
      status: latestPayment.status,
      receipt: latestPayment.transaction_reference,
      description: result.ResultDesc || "Payment status checked.",
      safaricomResultCode: result.ResultCode ?? null,
    });

  } catch (error) {
    console.error("M-Pesa query error:", error);

    return json({
      error:
        error instanceof Error
          ? error.message
          : "Unable to query M-Pesa payment.",
    }, 400);
  }
});
