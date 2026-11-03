import { closeRealtime, getTelegramSession, requestTelegramAuth } from "./client";

export type SignInResult =
  | { ok: true }
  | { ok: false; needsPassword: true }
  | { ok: false; error: string };

export async function sendCode(phone: string): Promise<{ isCodeViaApp: boolean }> {
  return requestTelegramAuth("sendCode", { phone });
}

export async function signInWithCode(_phone: string, code: string): Promise<SignInResult> {
  const result = await requestTelegramAuth<{ success: boolean; needsPassword?: boolean }>("signInWithCode", { code });
  if (result.needsPassword) return { ok: false, needsPassword: true };
  return { ok: true };
}

export async function checkPassword(password: string): Promise<SignInResult> {
  await requestTelegramAuth("checkPassword", { password });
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
