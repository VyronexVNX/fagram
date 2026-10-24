import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { action } = await req.json();

    if (action === "getConfig") {
      const apiIdRaw = Deno.env.get("TELEGRAM_API_ID");
      const apiHash = Deno.env.get("TELEGRAM_API_HASH")?.trim();
      const apiId = apiIdRaw ? Number(apiIdRaw) : NaN;
      if (!Number.isSafeInteger(apiId) || apiId <= 0 || !apiHash) {
        return new Response(
          JSON.stringify({ success: false, error: "Telegram API credentials are not configured correctly" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ success: true, apiId, apiHash }),
        {
          headers: {
            ...corsHeaders,
            "Cache-Control": "no-store",
            "Content-Type": "application/json",
          },
        }
      );
    }

    return new Response(JSON.stringify({ success: false, error: `Unknown action: ${action}` }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return new Response(JSON.stringify({ success: false, error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
