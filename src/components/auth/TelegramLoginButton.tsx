import { useState } from "react";
import { motion } from "framer-motion";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { startTelegramLogin } from "@/lib/telegramOAuth";

interface Props {
  onAuthSuccess?: () => void;
}

export function TelegramLoginButton(_: Props) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      await startTelegramLogin();
      // browser redirects away
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Could not start Telegram sign-in");
      setLoading(false);
    }
  };

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      disabled={loading}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="flex items-center justify-center gap-2 w-full h-11 rounded-xl bg-[#229ED9] hover:bg-[#1f8fc4] transition-colors text-white font-semibold text-sm disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <>
          <Send className="h-4 w-4" />
          Continue with Telegram
        </>
      )}
    </motion.button>
  );
}
