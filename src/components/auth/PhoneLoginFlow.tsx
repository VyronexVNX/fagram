import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Phone, KeyRound, Shield, Loader2, ArrowRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { FagramLogo } from "@/components/FagramLogo";
import { sendCode, signInWithCode, checkPassword } from "@/lib/telegram/auth";

type Step = "phone" | "code" | "password";

export function PhoneLoginFlow({ onSignedIn }: { onSignedIn: () => void }) {
  const [step, setStep] = useState<Step>("phone");
  const [loading, setLoading] = useState(false);
  const [phone, setPhone] = useState("");
  const [phoneCodeHash, setPhoneCodeHash] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) return;
    setLoading(true);
    try {
      const normalized = phone.trim().startsWith("+") ? phone.trim() : `+${phone.trim()}`;
      const { phoneCodeHash } = await sendCode(normalized);
      setPhone(normalized);
      setPhoneCodeHash(phoneCodeHash);
      setStep("code");
      toast.success("Code sent to your Telegram app");
    } catch (e: any) {
      console.error(e);
      toast.error(e?.errorMessage || e?.message || "Failed to send code");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    try {
      const res = await signInWithCode(phone, phoneCodeHash, code.trim());
      if (res.ok) {
        toast.success("Signed in to Telegram");
        onSignedIn();
      } else if ("needsPassword" in res && res.needsPassword) {
        setStep("password");
        toast.info("Two-step verification enabled — enter your password");
      } else {
        toast.error(("error" in res && res.error) || "Sign-in failed");
      }
    } catch (e: any) {
      toast.error(e?.message || "Sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleCheckPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setLoading(true);
    try {
      const res = await checkPassword(password);
      if (res.ok) {
        toast.success("Signed in to Telegram");
        onSignedIn();
      } else {
        toast.error(("error" in res && res.error) || "Wrong password");
      }
    } catch (e: any) {
      toast.error(e?.message || "Wrong password");
    } finally {
      setLoading(false);
    }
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
            className="space-y-4"
          >
            <div className="text-center mb-2">
              <p className="text-sm text-muted-foreground">
                Enter your Telegram phone number to sign in.
              </p>
            </div>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="tel"
                inputMode="tel"
                placeholder="+1 555 123 4567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoFocus
                className="pl-10 h-11 rounded-xl bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary"
                required
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl gradient-primary text-primary-foreground font-semibold text-sm border-0"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span className="flex items-center gap-2 justify-center">
                  Send Code <ArrowRight className="h-4 w-4" />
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
            className="space-y-4"
          >
            <div className="text-center mb-2">
              <p className="text-sm text-muted-foreground">
                Enter the code Telegram just sent to <span className="text-foreground font-medium">{phone}</span>.
              </p>
            </div>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="12345"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                autoFocus
                className="pl-10 h-11 rounded-xl bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary tracking-widest text-center"
                required
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl gradient-primary text-primary-foreground font-semibold text-sm border-0"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify"}
            </Button>
            <button
              type="button"
              onClick={() => setStep("phone")}
              className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Use a different phone number
            </button>
          </motion.form>
        )}

        {step === "password" && (
          <motion.form
            key="password"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            onSubmit={handleCheckPassword}
            className="space-y-4"
          >
            <div className="text-center mb-2">
              <p className="text-sm text-muted-foreground">
                Two-step verification is enabled. Enter your cloud password.
              </p>
            </div>
            <div className="relative">
              <Shield className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="password"
                placeholder="Cloud password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                className="pl-10 h-11 rounded-xl bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary"
                required
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl gradient-primary text-primary-foreground font-semibold text-sm border-0"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sign In"}
            </Button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
