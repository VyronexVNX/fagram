import { motion } from "framer-motion";
import { ArrowLeft, Moon, Sun } from "lucide-react";
import { useNavigate, Link } from "react-router-dom";
import { FagramLogo } from "@/components/FagramLogo";
import { useAppTheme } from "@/components/app/ThemeProvider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
  const navigate = useNavigate();
  const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
  const canGoBack = typeof window !== "undefined" && window.history.length > 1;

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto flex min-h-screen w-full max-w-sm flex-col px-6 pb-6 pt-5">
        <div className="flex items-center justify-between">
          {canGoBack ? (
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="-ml-2 rounded-full p-2 text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
            </button>
          ) : (
            <span className="size-9" aria-hidden="true" />
          )}
          <button
            type="button"
            aria-label={`Switch to ${nextTheme} theme`}
            title={`Switch to ${nextTheme} theme`}
            aria-pressed={resolvedTheme === "dark"}
            onClick={() => setTheme(nextTheme)}
            className="-mr-2 rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="size-5" aria-hidden="true" />
            ) : (
              <Moon className="size-5" aria-hidden="true" />
            )}
          </button>
        </div>

        <motion.main
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex flex-1 flex-col justify-center py-10"
        >
          <div className="mb-10 flex flex-col items-center gap-3 text-center">
            <h1 className="inline-flex items-center justify-center">
              <FagramLogo size="lg" />
            </h1>
            <p className="text-[15px] text-muted-foreground">Log in with phone number</p>
          </div>

          {backendNotice && (
            <Alert className="mb-5 border-destructive/50 bg-transparent">
              <AlertTitle>Sign-in service unavailable</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <span>{backendNotice}</span>
                <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                  Retry connection
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <PhoneLoginFlow onSignedIn={onSignedIn} />

          <div className="mt-6 text-center">
            <Link
              to="/preview"
              className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              Explore the app preview
            </Link>
          </div>

          <div className="mt-8">
            <AccountManager />
          </div>
        </motion.main>

        <p className="text-center text-[11px] leading-5 text-muted-foreground/80">
          Telegram API credentials stay on the server. Sign-in state uses a secure, HttpOnly cookie over HTTPS.
        </p>
      </div>
    </div>
  );
}
