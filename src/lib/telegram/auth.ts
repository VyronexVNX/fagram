import { Api } from "telegram";
import { computeCheck } from "telegram/Password";
import { getClient, saveSession, clearSession, resetClient } from "./client";

export async function sendCode(phone: string): Promise<{ phoneCodeHash: string }> {
  const client = await getClient();
  const { apiId, apiHash } = (client as any)._initWith
    ? (client as any)._initWith
    : { apiId: (client as any).apiId, apiHash: (client as any).apiHash };

  const result: any = await client.invoke(
    new Api.auth.SendCode({
      phoneNumber: phone,
      apiId: apiId,
      apiHash: apiHash,
      settings: new Api.CodeSettings({
        allowFlashcall: false,
        currentNumber: true,
        allowAppHash: true,
      }),
    })
  );
  return { phoneCodeHash: result.phoneCodeHash };
}

export type SignInResult =
  | { ok: true }
  | { ok: false; needsPassword: true }
  | { ok: false; error: string };

export async function signInWithCode(
  phone: string,
  phoneCodeHash: string,
  code: string
): Promise<SignInResult> {
  const client = await getClient();
  try {
    await client.invoke(
      new Api.auth.SignIn({
        phoneNumber: phone,
        phoneCodeHash,
        phoneCode: code,
      })
    );
    saveSession(client);
    return { ok: true };
  } catch (e: any) {
    const msg: string = e?.errorMessage || e?.message || String(e);
    if (msg.includes("SESSION_PASSWORD_NEEDED")) {
      return { ok: false, needsPassword: true };
    }
    return { ok: false, error: msg };
  }
}

export async function checkPassword(password: string): Promise<SignInResult> {
  const client = await getClient();
  try {
    const pwd = await client.invoke(new Api.account.GetPassword());
    const check = await computeCheck(pwd, password);
    await client.invoke(new Api.auth.CheckPassword({ password: check }));
    saveSession(client);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.errorMessage || e?.message || String(e) };
  }
}

export async function logout() {
  try {
    const client = await getClient();
    await client.invoke(new Api.auth.LogOut());
  } catch {
    /* ignore */
  }
  clearSession();
  await resetClient();
}

export async function getMe() {
  const client = await getClient();
  return await client.getMe();
}
