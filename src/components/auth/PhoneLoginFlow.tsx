import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Phone, KeyRound, Shield, Loader2, ArrowRight } from "lucide-react";
import { Input } from "@/components/ui/input";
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

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function PhoneLoginFlow({ onSignedIn }: { onSignedIn: () => void }) {
  const [step, setStep] = useState<Step>("phone");
  const [loading, setLoading] = useState(false);
  const [phone, setPhone] = useState("");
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
    if (!phone.trim()) return;
    setLoading(true);
    try {
      const normalized = formatPhoneNumber(phone);
      const { isCodeViaApp } = await sendCode(normalized);
      setPhone(normalized);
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
    if (loading || resendCountdown > 0) return;
    setLoading(true);
    try {
      const { isCodeViaApp } = await sendCode(phone);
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
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            onSubmit={handleSendCode}
            className="flex flex-col gap-4"
          >
            <p className="text-center text-sm text-muted-foreground">
              Enter your Telegram phone number to sign in. Include the country code.
            </p>
            <div className="relative">
              <label className="sr-only" htmlFor="telegram-phone">Telegram phone number</label>
              <Phone aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="telegram-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+1 555 123 4567"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                autoFocus
                className="pl-10 h-11 rounded-xl bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary"
                required
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="w-full h-11 rounded-xl gradient-primary text-primary-foreground font-semibold text-sm border-0"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 aria-hidden="true" data-icon="inline-start" className="animate-spin" /> Sending code…
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  Send code <ArrowRight aria-hidden="true" data-icon="inline-end" />
                </span>
              )}
            </Button>
          </motion.form>
        )}

        {step === "code" && (
          <motion.form
            key="code"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            onSubmit={handleVerifyCode}
            className="flex flex-col gap-4"
          >
            <p className="text-center text-sm text-muted-foreground" role="status">
              Enter the code Telegram sent for <span className="font-medium text-foreground">{phone}</span>. Check your Telegram app first.
            </p>
            <div className="relative">
              <label className="sr-only" htmlFor="telegram-code">Telegram login code</label>
              <KeyRound aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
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
                className="pl-10 h-11 rounded-xl bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary tracking-widest text-center"
                required
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="w-full h-11 rounded-xl gradient-primary text-primary-foreground font-semibold text-sm border-0"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 aria-hidden="true" data-icon="inline-start" className="animate-spin" /> Verifying…
                </span>
              ) : "Verify code"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={loading || resendCountdown > 0}
              onClick={handleResendCode}
              className="w-full rounded-xl text-xs"
            >
              {resendCountdown > 0 ? `Resend code in ${resendCountdown}s` : "Resend code"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={loading}
              onClick={handleChangePhone}
              className="w-full rounded-xl text-xs text-muted-foreground"
            >
              Use a different phone number
            </Button>
          </motion.form>
        )}

        {step === "password" && (
          <motion.form
            key="password"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            onSubmit={handleCheckPassword}
            className="flex flex-col gap-4"
          >
            <p className="text-center text-sm text-muted-foreground">
              Two-step verification is enabled. Enter your Telegram password.
            </p>
            <div className="relative">
              <label className="sr-only" htmlFor="telegram-password">Telegram two-step verification password</label>
              <Shield aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="telegram-password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Cloud password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoFocus
                className="pl-10 h-11 rounded-xl bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary"
                required
              />
            </div>
            {passwordHint && (
              <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                Telegram password hint: <span className="text-foreground">{passwordHint}</span>
              </p>
            )}
            <Button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="w-full h-11 rounded-xl gradient-primary text-primary-foreground font-semibold text-sm border-0"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 aria-hidden="true" data-icon="inline-start" className="animate-spin" /> Signing in…
                </span>
              ) : "Sign in"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={loading}
              onClick={handleChangePhone}
              className="w-full rounded-xl text-xs text-muted-foreground"
            >
              Use a different phone number
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Your password is verified by Telegram and is not saved by Fagram.
            </p>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
