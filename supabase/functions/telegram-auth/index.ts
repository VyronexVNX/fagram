import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

serve(() => new Response(JSON.stringify({
  success: false,
  error: "This legacy Telegram sign-in endpoint has been retired. Use the app's Telegram sign-in flow.",
}), {
  status: 410,
  headers: {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
  },
}));
