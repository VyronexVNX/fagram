import { closeRealtime, getTelegramSession, requestTelegramAuth } from "./client";

export type SignInResult =
  | { ok: true }
  | { ok: false; needsPassword: true; passwordHint?: string }
  | { ok: false; error: string };

export async function sendCode(phone: string): Promise<{ isCodeViaApp: boolean }> {
  const result = await requestTelegramAuth<{ success: boolean; isCodeViaApp?: boolean }>("sendCode", { phone });
  if (!result.success) throw new Error("Telegram did not send a login code.");
  return { isCodeViaApp: !!result.isCodeViaApp };
}

export async function signInWithCode(code: string): Promise<SignInResult> {
  const result = await requestTelegramAuth<{
    success: boolean;
    needsPassword?: boolean;
    passwordHint?: string;
  }>("signInWithCode", { code });
  if (result.needsPassword) {
    return { ok: false, needsPassword: true, passwordHint: result.passwordHint };
  }
  if (!result.success) return { ok: false, error: "Telegram could not complete sign-in." };
  return { ok: true };
}

export async function checkPassword(password: string): Promise<SignInResult> {
  const result = await requestTelegramAuth<{ success: boolean }>("checkPassword", { password });
  if (!result.success) return { ok: false, error: "Telegram could not verify that password." };
  return { ok: true };
}

export async function logout() {
  try {
    await requestTelegramAuth("logout");
  } finally {
    closeRealtime();
  }
}

export async function getMe() {
  const session = await getTelegramSession();
  if (!session.authorized || !session.user) throw new Error("Sign in to Telegram first.");
  return session.user;
}
