import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { consumeVerifier, getRedirectUri } from "@/lib/telegramOAuth";
import { toast } from "sonner";
import { FagramLogo } from "@/components/FagramLogo";

export default function AuthCallback() {
  const navigate = useNavigate();
  const ranRef = useRef(false);
  const [status, setStatus] = useState("Completing Telegram sign-in…");

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    (async () => {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      const err = url.searchParams.get("error");

      if (err) {
        toast.error(`Telegram: ${err}`);
        navigate("/", { replace: true });
        return;
      }
      if (!code) {
        toast.error("Missing authorization code");
        navigate("/", { replace: true });
        return;
      }

      const verifier = consumeVerifier();
      if (!verifier) {
        toast.error("Session expired. Please sign in again.");
        navigate("/", { replace: true });
        return;
      }

      try {
        const { data, error } = await supabase.functions.invoke("telegram-oidc", {
          body: {
            action: "exchange",
            code,
            code_verifier: verifier,
            redirect_uri: getRedirectUri(),
          },
        });
        if (error) throw error;
        if (!data?.success || !data?.session) throw new Error(data?.error || "Auth failed");

        setStatus("Signing you in…");
        const { error: sessErr } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
        if (sessErr) throw sessErr;

        toast.success(`Welcome, ${data.user.display_name}!`);
        navigate("/", { replace: true });
      } catch (e: any) {
        console.error(e);
        toast.error(e?.message || "Telegram sign-in failed");
        navigate("/", { replace: true });
      }
    })();
  }, [navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="glass-panel rounded-2xl p-8 text-center max-w-sm">
        <div className="flex justify-center mb-4">
          <FagramLogo size="lg" showGlow />
        </div>
        <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary mb-3" />
        <p className="text-sm text-muted-foreground">{status}</p>
      </div>
    </div>
  );
}
