import { useEffect, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface TelegramAuthData {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

interface TelegramLoginButtonProps {
  botName: string;
  onAuthSuccess?: () => void;
}

// Extend Window interface for Telegram callback
declare global {
  interface Window {
    onTelegramAuth: (user: TelegramAuthData) => void;
  }
}

export function TelegramLoginButton({ botName, onAuthSuccess }: TelegramLoginButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scriptLoadedRef = useRef(false);

  const handleTelegramAuth = useCallback(async (userData: TelegramAuthData) => {
    console.log("Telegram auth data received:", userData);
    
    try {
      toast.loading("Signing in with Telegram...");
      
      const { data, error } = await supabase.functions.invoke("telegram-auth", {
        body: userData,
      });

      if (error) {
        console.error("Telegram auth error:", error);
        toast.dismiss();
        toast.error("Failed to authenticate with Telegram");
        return;
      }

      if (data.success && data.session) {
        // Set the session in Supabase client
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });

        if (sessionError) {
          console.error("Session error:", sessionError);
          toast.dismiss();
          toast.error("Failed to set session");
          return;
        }

        toast.dismiss();
        toast.success(`Welcome, ${data.user.display_name}!`);
        onAuthSuccess?.();
      } else {
        toast.dismiss();
        toast.error(data.error || "Authentication failed");
      }
    } catch (err) {
      console.error("Telegram auth error:", err);
      toast.dismiss();
      toast.error("An error occurred during authentication");
    }
  }, [onAuthSuccess]);

  useEffect(() => {
    // Set up the global callback
    window.onTelegramAuth = handleTelegramAuth;

    // Load Telegram widget script
    if (!scriptLoadedRef.current && containerRef.current) {
      scriptLoadedRef.current = true;
      
      const script = document.createElement("script");
      script.src = "https://telegram.org/js/telegram-widget.js?22";
      script.async = true;
      script.setAttribute("data-telegram-login", botName);
      script.setAttribute("data-size", "large");
      script.setAttribute("data-radius", "10");
      script.setAttribute("data-onauth", "onTelegramAuth(user)");
      script.setAttribute("data-request-access", "write");
      
      containerRef.current.appendChild(script);
    }

    return () => {
      // Cleanup
      delete (window as any).onTelegramAuth;
    };
  }, [botName, handleTelegramAuth]);

  return (
    <div className="w-full">
      {/* Telegram Widget Container */}
      <div ref={containerRef} className="flex justify-center min-h-[44px]" />
      
      {/* Fallback button if widget doesn't load */}
      <motion.a
        href={`https://t.me/${botName}?start=auth`}
        target="_blank"
        rel="noopener noreferrer"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="mt-3 flex items-center justify-center gap-2 w-full h-12 rounded-xl bg-[#0088cc] hover:bg-[#0077b5] transition-colors text-white font-semibold"
      >
        <Send className="h-5 w-5" />
        Continue with Telegram
      </motion.a>
    </div>
  );
}
