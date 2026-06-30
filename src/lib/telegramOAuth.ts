import { supabase } from "@/integrations/supabase/client";

const VERIFIER_KEY = "fagram_tg_verifier";
const REDIRECT_PATH = "/auth/callback";

function base64UrlEncode(bytes: Uint8Array): string {
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function generateVerifier(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64UrlEncode(new Uint8Array(digest));
}

export function getRedirectUri(): string {
  return `${window.location.origin}${REDIRECT_PATH}`;
}

export async function startTelegramLogin(): Promise<void> {
  const { data, error } = await supabase.functions.invoke("telegram-oidc", {
    body: { action: "config" },
  });
  if (error || !data?.clientId) {
    throw new Error(error?.message || "Telegram OAuth is not configured");
  }

  const verifier = generateVerifier();
  const challenge = await challengeFor(verifier);
  sessionStorage.setItem(VERIFIER_KEY, verifier);

  const params = new URLSearchParams({
    client_id: data.clientId,
    response_type: "code",
    redirect_uri: getRedirectUri(),
    scope: "openid profile",
    code_challenge: challenge,
    code_challenge_method: "S256",
  });

  window.location.href = `${data.authBase}/auth?${params.toString()}`;
}

export function consumeVerifier(): string | null {
  const v = sessionStorage.getItem(VERIFIER_KEY);
  if (v) sessionStorage.removeItem(VERIFIER_KEY);
  return v;
}
