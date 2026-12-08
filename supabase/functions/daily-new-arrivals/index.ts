
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-digest-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const STORE_NAME = "LUXURY FURNITURE MURANG'A";
const SENDER_EMAIL = "luxuryfurnituremurangatown@gmail.com";
const BUCKET = "furniture-images";

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] || character);
}

function eatDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function money(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "Contact us for price";
  return `KES ${value.toLocaleString("en-KE")}`;
}

function buildEmail(products: any[], storeUrl: string, unsubscribeUrl: string) {
  const cards = products.map((product) => {
    const image = product.image_url
      ? `<img src="${escapeHtml(product.image_url)}" alt="${escapeHtml(product.name)}" width="100%" style="display:block;width:100%;height:230px;object-fit:cover;border-radius:10px 10px 0 0;">`
      : `<div style="height:230px;background:#eee;border-radius:10px 10px 0 0;"></div>`;

    const productUrl = `${storeUrl}/product/${encodeURIComponent(product.slug || product.id)}`;

    return `
      <td width="50%" valign="top" style="padding:9px;width:50%;">
        <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e9e2d7;border-radius:10px;overflow:hidden;">
          <tr><td>${image}</td></tr>
          <tr><td style="padding:14px;">
            <h3 style="font-family:Georgia,serif;font-size:19px;color:#30251c;margin:0 0 8px;">${escapeHtml(product.name)}</h3>
            <p style="font-size:13px;line-height:1.6;color:#71675e;margin:0 0 10px;">${escapeHtml(product.description || "Discover this beautiful new addition to our furniture collection.")}</p>
            <p style="font-weight:bold;color:#9a713e;font-size:16px;margin:0 0 15px;">${money(product.price_on_request ? null : product.price)}</p>
            <a href="${escapeHtml(productUrl)}" style="display:inline-block;background:#30251c;color:#fff;text-decoration:none;padding:11px 17px;font-size:12px;letter-spacing:1px;border-radius:4px;">SHOP NOW</a>
          </td></tr>
        </table>
      </td>`;
  });

  const rows = [];
  for (let i = 0; i < cards.length; i += 2) {
    rows.push(`<tr>${cards[i]}${cards[i + 1] || '<td width="50%"></td>'}</tr>`);
  }

  return `
  <!doctype html>
  <html>
  <body style="margin:0;padding:0;background:#f5f1eb;font-family:Arial,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f1eb;padding:25px 8px;">
      <tr><td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:650px;background:#fff;">
          <tr><td align="center" style="background:#30251c;padding:35px 20px;">
            <p style="color:#d5b47a;letter-spacing:4px;font-size:11px;margin:0 0 12px;">${STORE_NAME}</p>
            <h1 style="font-family:Georgia,serif;color:#fff;font-size:30px;font-weight:normal;margin:0;">New Arrivals</h1>
            <p style="color:#e5d9c8;font-size:14px;margin:12px 0 0;">Fresh inspiration for your beautiful home.</p>
          </td></tr>
          <tr><td align="center" style="padding:25px 20px 10px;">
            <h2 style="font-family:Georgia,serif;color:#30251c;font-size:23px;font-weight:normal;">Discover What's New</h2>
            <p style="color:#71675e;font-size:14px;line-height:1.7;">Explore our latest furniture arrivals, carefully presented for your home. Find something you love today.</p>
          </td></tr>
          <tr><td style="padding:5px 10px 20px;">
            <table width="100%" cellpadding="0" cellspacing="0">${rows.join("")}</table>
          </td></tr>
          <tr><td align="center" style="padding:20px;background:#f5f1eb;">
            <a href="${escapeHtml(storeUrl)}/shop" style="display:inline-block;background:#9a713e;color:#fff;text-decoration:none;padding:15px 28px;font-size:13px;letter-spacing:1px;">EXPLORE ALL NEW ARRIVALS</a>
            <p style="font-family:Georgia,serif;color:#30251c;font-size:17px;margin:25px 0 8px;">Thank you for choosing us.</p>
            <p style="font-size:12px;color:#71675e;">${STORE_NAME}</p>
            <p style="font-size:11px;color:#888;line-height:1.7;">You are receiving this email because you opted in to product announcements.<br>
            <a href="${escapeHtml(unsubscribeUrl)}" style="color:#71675e;">Unsubscribe from new-arrival emails</a></p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
  </html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return response({ error: "Method not allowed" }, 405);
  }

  const secret = Deno.env.get("DIGEST_SECRET");
  if (!secret || req.headers.get("x-digest-secret") !== secret) {
    return response({ error: "Unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const webhookUrl = Deno.env.get("DIGEST_WEBHOOK_URL");
  const storeUrl = Deno.env.get("STORE_URL");

  if (!supabaseUrl || !serviceKey || !webhookUrl || !storeUrl) {
    return response({ error: "Missing server configuration" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  let digestId: string | null = null;

  try {
    const { testEmail } = await req.json().catch(() => ({}));
    const digestDate = eatDate();

    const { data: existing } = await supabase
      .from("product_email_digests")
      .select("id,status")
      .eq("digest_date", digestDate)
      .maybeSingle();

    if (existing?.status === "sent" || existing?.status === "empty") {
      return response({ message: "Today's digest has already been completed.", digest: existing });
    }

    if (existing?.status === "processing") {
      return response({ message: "Today's digest is already processing." }, 409);
    }

    if (existing) {
      digestId = existing.id;
      await supabase.from("product_email_digests").update({
        status: "processing",
        started_at: new Date().toISOString(),
        error_message: null,
      }).eq("id", digestId);
    } else {
      const { data, error } = await supabase
        .from("product_email_digests")
        .insert({
          digest_date: digestDate,
          status: "processing",
          started_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (error) throw error;
      digestId = data.id;
    }

    const { data: products, error: productError } = await supabase
      .from("products")
      .select("id,name,slug,description,price,price_on_request,published_at,status")
      .eq("status", "published")
      .gte("published_at", `${digestDate}T00:00:00+03:00`)
      .lt("published_at", `${digestDate}T00:00:00+03:00`.replace("00:00:00", "24:00:00"))
      .order("published_at", { ascending: true });

    if (productError) throw productError;

    const { data: alreadySent } = await supabase
      .from("product_email_digest_items")
      .select("product_id");

    const sentIds = new Set((alreadySent || []).map((item) => item.product_id));
    const newProducts = (products || []).filter((product) => !sentIds.has(product.id));

    if (!newProducts.length) {
      await supabase.from("product_email_digests").update({
        status: "empty",
        product_count: 0,
        completed_at: new Date().toISOString(),
      }).eq("id", digestId);

      return response({ message: "No new products to announce today." });
    }

    const productIds = newProducts.map((product) => product.id);

    const { data: images, error: imageError } = await supabase
      .from("product_images")
      .select("product_id,storage_path,sort_order")
      .in("product_id", productIds)
      .order("sort_order", { ascending: true });

    if (imageError) throw imageError;

    const imageMap: Record<string, string> = {};
    for (const image of images || []) {
      if (!imageMap[image.product_id]) {
        const { data } = supabase.storage.from(BUCKET).getPublicUrl(image.storage_path);
        imageMap[image.product_id] = data.publicUrl;
      }
    }

    const productsForEmail = newProducts.map((product) => ({
      ...product,
      image_url: imageMap[product.id] || null,
    }));

    const { error: itemError } = await supabase
      .from("product_email_digest_items")
      .insert(newProducts.map((product) => ({
        digest_id: digestId,
        product_id: product.id,
        product_name: product.name,
      })));

    if (itemError) throw itemError;

    let recipients: { id: string; email: string }[] = [];

    if (testEmail) {
      recipients = [{ id: "test", email: testEmail }];
    } else {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,email")
        .eq("role", "customer")
        .eq("product_email_opt_in", true)
        .not("email", "is", null);

      if (error) throw error;

      recipients = (data || [])
        .filter((customer) => customer.email && customer.email.includes("@"))
        .map((customer) => ({ id: customer.id, email: customer.email }));
    }

    if (!recipients.length) {
      await supabase.from("product_email_digests").update({
        status: "failed",
        product_count: newProducts.length,
        error_message: "No eligible opted-in customers were found.",
        completed_at: new Date().toISOString(),
      }).eq("id", digestId);

      return response({ error: "No eligible recipients. No customer emails were sent." }, 400);
    }

    const unsubscribeUrl = `${storeUrl}/account`;
    const html = buildEmail(productsForEmail, storeUrl, unsubscribeUrl);

    const { error: deliveryInsertError } = await supabase
      .from("product_email_deliveries")
      .insert(recipients.filter((r) => r.id !== "test").map((r) => ({
        digest_id: digestId,
        customer_id: r.id,
        email: r.email,
        status: "pending",
      })));

    if (deliveryInsertError && !testEmail) throw deliveryInsertError;

    const subject = `New furniture arrivals | ${STORE_NAME}`;

    const sendResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret,
        subject,
        html,
        recipients: recipients.map((recipient) => ({ email: recipient.email })),
      }),
    });

    const sendResult = await sendResponse.json();

    if (!sendResponse.ok || !sendResult.success) {
      throw new Error(sendResult.error || "Email provider rejected the campaign.");
    }

    let sentCount = 0;
    let failedCount = 0;

    for (const result of sendResult.results || []) {
      if (result.success) sentCount++;
      else failedCount++;

      const recipient = recipients.find((r) => r.email === result.email);
      if (recipient && recipient.id !== "test") {
        await supabase.from("product_email_deliveries").update({
          status: result.success ? "sent" : "failed",
          error_message: result.success ? null : result.error,
          sent_at: result.success ? new Date().toISOString() : null,
        }).eq("digest_id", digestId).eq("customer_id", recipient.id);
      }
    }

    await supabase.from("product_email_digests").update({
      status: failedCount === recipients.length ? "failed" : "sent",
      product_count: newProducts.length,
      recipient_count: recipients.length,
      sent_count: sentCount,
      failed_count: failedCount,
      completed_at: new Date().toISOString(),
    }).eq("id", digestId);

    return response({
      success: true,
      digestDate,
      products: newProducts.length,
      recipients: recipients.length,
      sent: sentCount,
      failed: failedCount,
      testMode: Boolean(testEmail),
    });

  } catch (error) {
    if (digestId) {
      await supabase.from("product_email_digests").update({
        status: "failed",
        error_message: String(error),
        completed_at: new Date().toISOString(),
      }).eq("id", digestId);
    }

    console.error("Daily digest error:", error);
    return response({ error: String(error) }, 500);
  }
});
