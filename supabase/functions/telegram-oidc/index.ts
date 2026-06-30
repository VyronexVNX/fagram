import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TELEGRAM_OAUTH_BASE = "https://oauth.telegram.org";
const CLIENT_ID = Deno.env.get("TELEGRAM_OAUTH_CLIENT_ID");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function decodeJwt(token: string): Record<string, any> {
  const [, payload] = token.split(".");
  const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
  return JSON.parse(atob(b64 + pad));
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!CLIENT_ID) throw new Error("TELEGRAM_OAUTH_CLIENT_ID is not configured");

    const body = await req.json();
    const action = body.action;

    if (action === "config") {
      return Response.json(
        { clientId: CLIENT_ID, authBase: TELEGRAM_OAUTH_BASE },
        { headers: corsHeaders }
      );
    }

    if (action === "exchange") {
      const { code, code_verifier, redirect_uri } = body;
      if (!code || !code_verifier || !redirect_uri) {
        return new Response(JSON.stringify({ error: "Missing code, verifier, or redirect_uri" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Exchange authorization code for id_token
      const form = new URLSearchParams({
        client_id: CLIENT_ID,
        code,
        grant_type: "authorization_code",
        redirect_uri,
        code_verifier,
      });

      const tokenRes = await fetch(`${TELEGRAM_OAUTH_BASE}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      });

      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.id_token) {
        console.error("Token exchange failed:", tokenData);
        return new Response(
          JSON.stringify({ error: tokenData.error || "Token exchange failed" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const claims = decodeJwt(tokenData.id_token);
      const telegramId = String(claims.sub);
      const displayName =
        [claims.given_name, claims.family_name].filter(Boolean).join(" ") ||
        claims.name ||
        `User ${telegramId}`;
      const username = claims.preferred_username || `tg_${telegramId}`;
      const avatarUrl = claims.picture || null;
      const email = `telegram_${telegramId}@fagram.app`;

      const supabase = createClient(SUPABASE_URL, SERVICE_ROLE);

      const { data: list } = await supabase.auth.admin.listUsers();
      const existing = list?.users?.find((u) => u.email === email);

      let userId: string;
      const tempPassword = crypto.randomUUID();

      if (existing) {
        userId = existing.id;
        await supabase.auth.admin.updateUserById(userId, { password: tempPassword });
      } else {
        const { data: created, error: createErr } = await supabase.auth.admin.createUser({
          email,
          password: tempPassword,
          email_confirm: true,
          user_metadata: {
            telegram_id: telegramId,
            username,
            display_name: displayName,
            avatar_url: avatarUrl,
          },
        });
        if (createErr) throw createErr;
        userId = created.user.id;
      }

      await supabase
        .from("profiles")
        .update({ display_name: displayName, avatar_url: avatarUrl, username })
        .eq("user_id", userId);

      const { data: signIn, error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password: tempPassword,
      });
      if (signInErr) throw signInErr;

      return Response.json(
        {
          success: true,
          session: signIn.session,
          user: { id: userId, telegram_id: telegramId, username, display_name: displayName, avatar_url: avatarUrl },
        },
        { headers: corsHeaders }
      );
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error("telegram-oidc error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
