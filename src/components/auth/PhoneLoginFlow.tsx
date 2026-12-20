import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { sendCode, signInWithCode, checkPassword } from "@/lib/telegram/auth";

type Step = "phone" | "code" | "password";

const RESEND_DELAY_SECONDS = 30;

function formatPhoneNumber(value: string) {
  const compact = value.trim().replace(/[\s()-]/g, "");
  if (compact.startsWith("00")) return `+${compact.slice(2)}`;
  return compact.startsWith("+") ? compact : `+${compact}`;
}

function normalizeDialCode(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  return `+${digits}`;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

const fieldClassName =
  "h-14 w-full rounded-xl border border-foreground/25 bg-transparent px-4 text-[15px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-foreground";

const primaryButtonClassName =
  "h-12 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90";

export function PhoneLoginFlow({ onSignedIn }: { onSignedIn: () => void }) {
  const [step, setStep] = useState<Step>("phone");
  const [loading, setLoading] = useState(false);
  const [countryCode, setCountryCode] = useState("+1");
  const [phone, setPhone] = useState("");
  const [fullPhone, setFullPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [passwordHint, setPasswordHint] = useState("");
  const [resendCountdown, setResendCountdown] = useState(0);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timeout = window.setTimeout(() => {
      setResendCountdown((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [resendCountdown]);

  const handleSendCode = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const dial = countryCode.replace(/\D/g, "");
    const national = phone.replace(/\D/g, "");
    if (!dial || !national) return;
    setLoading(true);
    try {
      const normalized = formatPhoneNumber(`+${dial}${national}`);
      const { isCodeViaApp } = await sendCode(normalized);
      setFullPhone(normalized);
      setCode("");
      setStep("code");
      setResendCountdown(RESEND_DELAY_SECONDS);
      toast.success(isCodeViaApp ? "Check your Telegram app for the login code." : "Telegram sent a login code.");
    } catch (error) {
      toast.error(errorMessage(error, "Failed to send the Telegram login code."));
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (loading || resendCountdown > 0 || !fullPhone) return;
    setLoading(true);
    try {
      const { isCodeViaApp } = await sendCode(fullPhone);
      setCode("");
      setResendCountdown(RESEND_DELAY_SECONDS);
      toast.success(isCodeViaApp ? "A fresh code was sent to your Telegram app." : "Telegram sent a fresh login code.");
    } catch (error) {
      toast.error(errorMessage(error, "Failed to resend the Telegram login code."));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    try {
      const result = await signInWithCode(code.trim());
      if (result.ok === true) {
        toast.success("Signed in to Telegram");
        onSignedIn();
      } else if ("needsPassword" in result && result.needsPassword) {
        setPasswordHint(result.passwordHint || "");
        setStep("password");
        toast.info("Two-step verification is enabled. Enter your Telegram password.");
      } else if ("error" in result) {
        toast.error(result.error);
      }
    } catch (error) {
      toast.error(errorMessage(error, "Telegram sign-in failed."));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password) return;
    setLoading(true);
    try {
      const result = await checkPassword(password);
      if (result.ok) {
        toast.success("Signed in to Telegram");
        onSignedIn();
      } else if ("error" in result) {
        toast.error(result.error);
      }
    } catch (error) {
      toast.error(errorMessage(error, "Telegram could not verify that password."));
    } finally {
      setLoading(false);
    }
  };

  const handleChangePhone = () => {
    setCode("");
    setPassword("");
    setPasswordHint("");
    setResendCountdown(0);
    setStep("phone");
  };

  return (
    <div className="w-full">
      <AnimatePresence mode="wait">
        {step === "phone" && (
          <motion.form
            key="phone"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleSendCode}
            className="flex flex-col gap-5"
          >
            <div className="flex h-14 items-center gap-3 rounded-xl border border-foreground/25 bg-transparent px-4 transition-colors focus-within:border-foreground">
              <label className="sr-only" htmlFor="telegram-country-code">
                Country calling code
              </label>
              <input
                id="telegram-country-code"
                name="countryCode"
                type="tel"
                inputMode="tel"
                autoComplete="tel-country-code"
                value={countryCode}
                onChange={(event) => setCountryCode(normalizeDialCode(event.target.value))}
                className="w-9 bg-transparent text-[15px] font-medium text-foreground outline-none"
                required
              />
              <span aria-hidden="true" className="h-6 w-px shrink-0 bg-border" />
              <label className="sr-only" htmlFor="telegram-phone">
                Phone number
              </label>
              <input
                id="telegram-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="(201) 555-0192"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                autoFocus
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
                required
              />
            </div>
            <Button type="submit" disabled={loading} aria-busy={loading} className={primaryButtonClassName}>
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" /> Sending code…
                </span>
              ) : (
                "Continue"
              )}
            </Button>
          </motion.form>
        )}

        {step === "code" && (
          <motion.form
            key="code"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleVerifyCode}
            className="flex flex-col gap-4"
          >
            <p className="text-center text-sm leading-relaxed text-muted-foreground" role="status">
              Enter the code Telegram sent to <span className="font-medium text-foreground">{fullPhone}</span>
            </p>
            <label className="sr-only" htmlFor="telegram-code">
              Telegram login code
            </label>
            <input
              id="telegram-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{4,8}"
              maxLength={8}
              placeholder="12345"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              autoFocus
              className={`${fieldClassName} text-center text-lg tracking-[0.4em]`}
              required
            />
            <Button type="submit" disabled={loading} aria-busy={loading} className={primaryButtonClassName}>
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" /> Verifying…
                </span>
              ) : (
                "Continue"
              )}
            </Button>
            <div className="flex items-center justify-center gap-5 text-sm text-muted-foreground">
              <button
                type="button"
                disabled={loading || resendCountdown > 0}
                onClick={handleResendCode}
                className="underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:cursor-default disabled:no-underline disabled:opacity-60"
              >
                {resendCountdown > 0 ? `Resend code in ${resendCountdown}s` : "Resend code"}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleChangePhone}
                className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                Change number
              </button>
            </div>
          </motion.form>
        )}

        {step === "password" && (
          <motion.form
            key="password"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleCheckPassword}
            className="flex flex-col gap-4"
          >
            <p className="text-center text-sm leading-relaxed text-muted-foreground">
              Two-step verification is enabled. Enter your Telegram password.
            </p>
            <label className="sr-only" htmlFor="telegram-password">
              Telegram two-step verification password
            </label>
            <input
              id="telegram-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Cloud password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoFocus
              className={fieldClassName}
              required
            />
            {passwordHint && (
              <p className="rounded-xl border border-border px-4 py-3 text-xs text-muted-foreground">
                Telegram password hint: <span className="text-foreground">{passwordHint}</span>
              </p>
            )}
            <Button type="submit" disabled={loading} aria-busy={loading} className={primaryButtonClassName}>
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" /> Signing in…
                </span>
              ) : (
                "Continue"
              )}
            </Button>
            <div className="flex items-center justify-center">
              <button
                type="button"
                disabled={loading}
                onClick={handleChangePhone}
                className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
              >
                Use a different phone number
              </button>
            </div>
            <p className="text-center text-xs text-muted-foreground">
              Your password is verified by Telegram and is not saved by Fagram.
            </p>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
