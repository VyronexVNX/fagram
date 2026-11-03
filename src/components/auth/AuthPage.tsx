import { motion } from "framer-motion";
import { FagramLogo } from "@/components/FagramLogo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PhoneLoginFlow } from "./PhoneLoginFlow";

export function AuthPage({
  onSignedIn,
  backendNotice,
}: {
  onSignedIn: () => void;
  backendNotice?: string | null;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="text-center mb-6"
        >
          <div className="inline-flex items-center justify-center mb-3">
            <FagramLogo size="lg" showGlow />
          </div>
          <h1 className="font-display text-2xl font-bold gradient-text mb-1">Fagram</h1>
          <p className="text-sm text-muted-foreground">
            Sign in with your Telegram account to see your chats.
          </p>
        </motion.div>

        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="glass-panel rounded-2xl p-6 shadow-xl"
        >
          {backendNotice && (
            <Alert className="mb-4 border-primary/30">
              <AlertTitle>Vercel functions needed</AlertTitle>
              <AlertDescription>{backendNotice}</AlertDescription>
            </Alert>
          )}
          <PhoneLoginFlow onSignedIn={onSignedIn} />
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-center text-xs text-muted-foreground mt-5"
        >
          Your Telegram API credentials stay server-side. Sign-in state is maintained with a secure, HttpOnly cookie on Vercel.
        </motion.p>
      </div>
    </div>
  );
}
