import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface TelegramAuthData {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

declare global {
  interface Window {
    onTelegramAuth?: (user: TelegramAuthData) => void;
  }
}

const BOT_USERNAME = "FagramAuthBot";

export function TelegramLoginButton({ onAuthSuccess }: { onAuthSuccess?: () => void } = {}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    window.onTelegramAuth = async (user: TelegramAuthData) => {
      setLoading(true);
      try {
        const { data, error } = await supabase.functions.invoke("telegram-auth", {
          body: user,
        });
        if (error) throw error;
        if (!data?.success) throw new Error(data?.error || "Authentication failed");

        if (data.session?.access_token && data.session?.refresh_token) {
          const { error: sessErr } = await supabase.auth.setSession({
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          });
          if (sessErr) throw sessErr;
        }

        toast.success(`Welcome, ${data.user.display_name}!`);
        onAuthSuccess?.();
      } catch (e: any) {
        console.error("Telegram auth error:", e);
        toast.error(e?.message || "Failed to authenticate with Telegram");
      } finally {
        setLoading(false);
      }
    };

    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = "";

    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.setAttribute("data-telegram-login", BOT_USERNAME);
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "10");
    script.setAttribute("data-onauth", "onTelegramAuth(user)");
    script.setAttribute("data-request-access", "write");
    el.appendChild(script);

    return () => {
      el.innerHTML = "";
      delete window.onTelegramAuth;
    };
  }, [onAuthSuccess]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={containerRef} className="flex justify-center min-h-[44px]" />
      {loading && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Signing you in…
        </div>
      )}
    </div>
  );
}
