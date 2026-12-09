
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return json({ error: "Authentication required." }, 401);
    }

    // Verify the caller's actual Supabase session.
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });

    const { data: authData, error: authError } =
      await userClient.auth.getUser();

    if (authError || !authData.user) {
      return json({ error: "Invalid or expired session." }, 401);
    }

    // Service-role client is used only inside this server-side function.
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    const actorId = authData.user.id;

    const OWNER_EMAIL = "martinwayny9@gmail.com";

    // Verify the authenticated owner's email.
    const actorEmail = String(
      authData.user.email || ""
    ).trim().toLowerCase();

    if (actorEmail !== OWNER_EMAIL) {
      return json({
        error: "Only the Store Owner can manage account access."
      }, 403);
    }

    // Verify the owner's database profile.
    const { data: actor, error: actorError } = await admin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorId)
      .maybeSingle();

    if (actorError) {
      console.error("Owner profile lookup failed:", actorError);

      return json({
        error: "Owner profile lookup failed: " + actorError.message
      }, 500);
    }

    if (!actor) {
      return json({
        error: "Store Owner profile was not found."
      }, 403);
    }

    if (actor.role !== "owner") {
      return json({
        error: "Store Owner does not have the required owner role."
      }, 403);
    }

    if (actor.is_active !== true) {
      return json({
        error: "The Store Owner account is inactive."
      }, 403);
    }

    const { userId, action, reason } = await req.json();

    if (
      typeof userId !== "string" ||
      !["activate", "deactivate"].includes(action)
    ) {
      return json({ error: "Invalid user ID or action." }, 400);
    }

    if (userId === actorId) {
      return json({ error: "You cannot change your own account status." }, 400);
    }

    if (action === "deactivate" &&
        (typeof reason !== "string" || !reason.trim())) {
      return json({ error: "A reason is required for deactivation." }, 400);
    }

    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id, email, full_name, role, is_active")
      .eq("id", userId)
      .single();

    if (targetError || !target) {
      return json({ error: "Customer account not found." }, 404);
    }

    if (target.role === "owner") {
      return json({ error: "Owner accounts cannot be changed here." }, 403);
    }

    if (action === "deactivate" && target.is_active === false) {
      return json({ error: "This account is already inactive." }, 409);
    }

    if (action === "activate" && target.is_active === true) {
      return json({ error: "This account is already active." }, 409);
    }

    // Ban or unban the actual Supabase Auth account.
    const { error: authUpdateError } =
      await admin.auth.admin.updateUserById(userId, {
        ban_duration: action === "deactivate" ? "876000h" : "none",
      });

    if (authUpdateError) {
      return json({ error: `Authentication update failed: ${authUpdateError.message}` }, 500);
    }

    const nextActive = action === "activate";

    const { error: profileError } = await admin
      .from("profiles")
      .update({ is_active: nextActive })
      .eq("id", userId);

    if (profileError) {
      // Roll back the Auth change if the profile update fails.
      await admin.auth.admin.updateUserById(userId, {
        ban_duration: action === "deactivate" ? "none" : "876000h",
      });

      return json({ error: `Profile update failed: ${profileError.message}` }, 500);
    }

    const { error: auditError } = await admin.from("audit_logs").insert({
      actor_id: actorId,
      action: action === "deactivate"
        ? "customer_account_deactivated"
        : "customer_account_activated",
      table_name: "profiles",
      record_id: userId,
      details: {
        customer_email: target.email,
        customer_name: target.full_name,
        previous_status: target.is_active,
        new_status: nextActive,
        reason: action === "deactivate" ? reason.trim() : null,
      },
    });

    if (auditError) {
      console.error("Audit logging failed:", auditError.message);
      return json({
        success: true,
        warning: "Account status changed, but audit logging failed. Check audit_logs permissions.",
        is_active: nextActive,
      });
    }

    return json({
      success: true,
      message: action === "deactivate"
        ? "Customer account deactivated."
        : "Customer account activated.",
      is_active: nextActive,
    });
  } catch (error) {
    console.error("Account management error:", error);
    return json({ error: "An unexpected server error occurred." }, 500);
  }
});
