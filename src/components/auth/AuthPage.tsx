import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { FagramLogo } from "@/components/FagramLogo";
import { Button } from "@/components/ui/button";
import { useAppTheme } from "@/components/app/ThemeProvider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Link } from "react-router-dom";
import { PhoneLoginFlow } from "./PhoneLoginFlow";
import { AccountManager } from "@/components/app/AccountManager";

export function AuthPage({
  onSignedIn,
  onRetry,
  backendNotice,
}: {
  onSignedIn: () => void;
  onRetry: () => void;
  backendNotice?: string | null;
}) {
  const { resolvedTheme, setTheme } = useAppTheme();
  const nextTheme = resolvedTheme === "dark" ? "light" : "dark";

  return (
    <div className="min-h-screen flex items-start justify-center bg-background p-4 py-6 md:items-center">
      <div className="w-full max-w-md">
        <div className="mb-2 flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Switch to ${nextTheme} theme`}
            title={`Switch to ${nextTheme} theme`}
            aria-pressed={resolvedTheme === "dark"}
            onClick={() => setTheme(nextTheme)}
          >
            {resolvedTheme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </Button>
        </div>
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="text-center mb-6"
        >
          <h1 className="mb-3 inline-flex items-center justify-center">
            <FagramLogo size="lg" showGlow />
          </h1>
          <p className="text-sm text-muted-foreground">
            Sign in with your Telegram account to see your chats.
          </p>
        </motion.div>

        <div className="mb-4"><AccountManager /></div>

        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="glass-panel rounded-2xl p-6 shadow-xl"
        >
          {backendNotice && (
            <Alert className="mb-4 border-primary/30">
              <AlertTitle>Sign-in service unavailable</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <span>{backendNotice}</span>
                <Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry connection</Button>
              </AlertDescription>
            </Alert>
          )}
          <PhoneLoginFlow onSignedIn={onSignedIn} />
          <div className="mt-5 border-t border-border pt-5 text-center">
            <p className="text-sm font-medium">Want to look around first?</p>
            <Button asChild variant="outline" className="mt-3 w-full">
              <Link to="/preview">Explore the app preview</Link>
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">Demo screens only; no Telegram account is needed.</p>
          </div>
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-center text-xs text-muted-foreground mt-5"
        >
          Telegram API credentials stay on the server. Sign-in state uses a secure, HttpOnly cookie over HTTPS.
        </motion.p>
      </div>
    </div>
  );
}
