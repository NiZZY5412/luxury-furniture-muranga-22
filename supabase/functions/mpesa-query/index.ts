import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };

function timestamp() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  try {
    const { orderId, checkoutRequestId } = await request.json();
    if (!orderId || !checkoutRequestId) return new Response(JSON.stringify({ error: "orderId and checkoutRequestId are required." }), { status: 400, headers });
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: payment, error: paymentError } = await admin.from("payments").select("id,order_id,amount,status,checkout_request_id").eq("order_id", orderId).eq("checkout_request_id", checkoutRequestId).single();
    if (paymentError || !payment) throw new Error("Payment request not found.");
    if (payment.status !== "pending") return new Response(JSON.stringify({ status: payment.status }), { headers });

    const baseUrl = Deno.env.get("MPESA_ENVIRONMENT") === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke";
    const credentials = btoa(`${Deno.env.get("MPESA_CONSUMER_KEY")}:${Deno.env.get("MPESA_CONSUMER_SECRET")}`);
    const tokenResponse = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${credentials}` } });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) throw new Error("Unable to authenticate with M-Pesa.");
    const shortcode = Deno.env.get("MPESA_SHORTCODE");
    const passkey = Deno.env.get("MPESA_PASSKEY");
    const time = timestamp();
    const queryResponse = await fetch(`${baseUrl}/mpesa/stkpushquery/v1/query`, { method: "POST", headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ BusinessShortCode: shortcode, Password: btoa(`${shortcode}${passkey}${time}`), Timestamp: time, CheckoutRequestID: checkoutRequestId }) });
    const result = await queryResponse.json();
    if (String(result.ResultCode) === "0") await admin.from("payments").update({ status: "paid", result_code: "0", result_description: result.ResultDesc, paid_at: new Date().toISOString(), payment_date: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", payment.id).eq("status", "pending");
    return new Response(JSON.stringify({ status: String(result.ResultCode) === "0" ? "paid" : "pending", description: result.ResultDesc }), { headers });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unable to query M-Pesa payment." }), { status: 400, headers });
  }
});
