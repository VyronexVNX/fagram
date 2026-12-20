import type { IncomingMessage, ServerResponse } from "node:http";
import { Api, TelegramClient } from "telegram";
import {
  checkTelegramAuthRateLimit,
  type TelegramAuthRateLimitAction,
} from "../server/telegram-rate-limit.js";
import { computeCheck } from "telegram/Password.js";
import { applyCorsHeaders, handleCorsPreflight } from "../server/api-origin.js";
import { AccountVaultExpiredError, isVaultSecret, MAX_TELEGRAM_ACCOUNTS, newVaultSecret, readAccounts, saveAccount, updateAccounts } from "../server/telegram-accounts.js";
import {
  clearPendingLoginCookie,
  clearAccountVaultCookie,
  clearTelegramCookies,
  createTelegramClient,
  disconnectTelegramClient,
  isSameOrigin,
  publicTelegramError,
  readJsonBody,
  readPendingLogin,
  readAccountVaultSecret,
  readTelegramSession,
  sendJson,
  setPendingLogin,
  setAccountVaultSecret,
  setTelegramSession,
  serializeUser,
  telegramErrorCode,
  type PendingTelegramLogin,
} from "../server/telegram.js";

type ApiRequest = IncomingMessage & { method?: string; body?: unknown };

async function enforceAuthRateLimit(
  req: ApiRequest,
  res: ServerResponse,
  action: TelegramAuthRateLimitAction,
  phone: string
) {
  try {
    const retryAfter = await checkTelegramAuthRateLimit(req, action, phone);
    if (retryAfter === null) return false;
    res.setHeader("Retry-After", String(retryAfter));
    const message = action === "sendCode"
      ? "Too many code requests. Wait before trying again."
      : "Too many login attempts. Wait before trying again.";
    sendJson(res, 429, { error: message, retryAfter });
  } catch {
    sendJson(res, 503, { error: "Telegram sign-in is temporarily unavailable. Try again shortly." });
  }
  return true;
}

function methodNotAllowed(res: ServerResponse) {
  res.setHeader("Allow", "POST");
  sendJson(res, 405, { error: "Method not allowed." });
}

function validPending(pending: PendingTelegramLogin | null): pending is PendingTelegramLogin {
  return !!pending && pending.session.length > 0 && pending.phoneCodeHash.length > 0;
}

export default async function handler(req: ApiRequest, res: ServerResponse) {
  if (handleCorsPreflight(req, res)) return;
  applyCorsHeaders(req, res);
  if (req.method !== "POST") return methodNotAllowed(res);
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: "Request origin was rejected." });
  const contentType = req.headers["content-type"];
  if (typeof contentType !== "string" || !/^application\/json(?:\s*;|$)/i.test(contentType.trim())) {
    return sendJson(res, 415, { error: "Content-Type must be application/json." });
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "The request body is invalid." });
  }

  const action = typeof body.action === "string" ? body.action : "";
  if (action === "sendCode") {
    const phone = typeof body.phone === "string" ? body.phone.trim().replace(/[\s()-]/g, "") : "";
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return sendJson(res, 400, { error: "Enter a valid international phone number." });
    }
    const vaultSecret = readAccountVaultSecret(req);
    if (vaultSecret) {
      try {
        if (!isVaultSecret(vaultSecret)) throw new Error("Account storage is unavailable.");
        const accounts = await readAccounts(vaultSecret);
        if (accounts.length >= MAX_TELEGRAM_ACCOUNTS) return sendJson(res, 409, { error: "You can add up to 20 accounts. Sign out of one first." });
      } catch (error) {
        if (!(error instanceof AccountVaultExpiredError)) {
          return sendJson(res, 503, { error: "Account storage is temporarily unavailable. Try again shortly." });
        }
        clearAccountVaultCookie(req, res);
      }
    }
    if (await enforceAuthRateLimit(req, res, "sendCode", phone)) return;

    let client: TelegramClient | null;
    try {
      client = await createTelegramClient();
      const credentials = {
        apiId: Number(process.env.TELEGRAM_API_ID),
        apiHash: process.env.TELEGRAM_API_HASH?.trim() || "",
      };
      const result = await client.sendCode(credentials, phone);
      const pending: PendingTelegramLogin = {
        phone,
        phoneCodeHash: result.phoneCodeHash,
        session: client.session.save(),
      };
      setPendingLogin(req, res, pending);
      return sendJson(res, 200, { success: true, isCodeViaApp: result.isCodeViaApp });
    } catch (error) {
      return sendJson(res, 400, { error: publicTelegramError(error) });
    } finally {
      await disconnectTelegramClient(client);
    }
  }

  if (action === "signInWithCode") {
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const pending = readPendingLogin(req);
    if (!validPending(pending)) {
      return sendJson(res, 400, { error: "Request a new Telegram login code first." });
    }
    if (!/^\d{4,8}$/.test(code)) {
      return sendJson(res, 400, { error: "Enter the code Telegram sent you." });
    }
    if (await enforceAuthRateLimit(req, res, "signInWithCode", pending.phone)) return;

    let client: TelegramClient | null;
    try {
      client = await createTelegramClient(pending.session);
      try {
        const authorization = await client.invoke(new Api.auth.SignIn({
          phoneNumber: pending.phone,
          phoneCodeHash: pending.phoneCodeHash,
          phoneCode: code,
        }));
        if (authorization instanceof Api.auth.AuthorizationSignUpRequired) {
          clearPendingLoginCookie(req, res);
          return sendJson(res, 409, {
            error: "This phone number is not registered with Telegram. Create an account in Telegram first, then sign in here.",
          });
        }
      } catch (error) {
        if (telegramErrorCode(error).includes("SESSION_PASSWORD_NEEDED")) {
          const passwordInfo = await client.invoke(new Api.account.GetPassword());
          setPendingLogin(req, res, { ...pending, session: client.session.save() });
          return sendJson(res, 200, {
            success: false,
            needsPassword: true,
            passwordHint: String(passwordInfo?.hint || ""),
          });
        }
        throw error;
      }

      const user = serializeUser(await client.getMe());
      if (!user?.id) throw new Error("Telegram could not verify this account.");
      const session = client.session.save();
      const vaultSecret = readAccountVaultSecret(req);
      if (vaultSecret) {
        try {
          if (!isVaultSecret(vaultSecret)) throw new Error("Account storage is unavailable.");
          await updateAccounts(vaultSecret, (accounts) => saveAccount(accounts, { user, session }));
          setAccountVaultSecret(req, res, vaultSecret);
        } catch {
          try { await client.invoke(new Api.auth.LogOut()); } catch { /* The new session may already be unavailable. */ }
          clearPendingLoginCookie(req, res);
          return sendJson(res, 503, { error: "Could not save this account. Request a new code and try again." });
        }
      }
      setTelegramSession(req, res, session);
      clearPendingLoginCookie(req, res);
      return sendJson(res, 200, { success: true, user });
    } catch (error) {
      return sendJson(res, 400, { error: publicTelegramError(error) });
    } finally {
      await disconnectTelegramClient(client);
    }
  }

  if (action === "checkPassword") {
    const password = typeof body.password === "string" ? body.password : "";
    const pending = readPendingLogin(req);
    if (!validPending(pending)) {
      return sendJson(res, 400, { error: "Request a new Telegram login code first." });
    }
    if (!password || password.length > 256) {
      return sendJson(res, 400, { error: "Enter your Telegram two-step verification password." });
    }
    if (await enforceAuthRateLimit(req, res, "checkPassword", pending.phone)) return;

    let client: TelegramClient | null;
    try {
      client = await createTelegramClient(pending.session);
      const passwordInfo = await client.invoke(new Api.account.GetPassword());
      const passwordCheck = await computeCheck(passwordInfo, password);
      await client.invoke(new Api.auth.CheckPassword({ password: passwordCheck }));
      const user = serializeUser(await client.getMe());
      if (!user?.id) throw new Error("Telegram could not verify this account.");
      const session = client.session.save();
      const vaultSecret = readAccountVaultSecret(req);
      if (vaultSecret) {
        try {
          if (!isVaultSecret(vaultSecret)) throw new Error("Account storage is unavailable.");
          await updateAccounts(vaultSecret, (accounts) => saveAccount(accounts, { user, session }));
          setAccountVaultSecret(req, res, vaultSecret);
        } catch {
          try { await client.invoke(new Api.auth.LogOut()); } catch { /* The new session may already be unavailable. */ }
          clearPendingLoginCookie(req, res);
          return sendJson(res, 503, { error: "Could not save this account. Request a new code and try again." });
        }
      }
      setTelegramSession(req, res, session);
      clearPendingLoginCookie(req, res);
      return sendJson(res, 200, { success: true, user });
    } catch (error) {
      return sendJson(res, 400, { error: publicTelegramError(error) });
    } finally {
      await disconnectTelegramClient(client);
    }
  }

  if (action === "accounts") {
    let secret = readAccountVaultSecret(req);
    if (secret && !isVaultSecret(secret)) return sendJson(res, 401, { error: "Account storage is unavailable." });
    let accounts: Awaited<ReturnType<typeof readAccounts>> | null = null;
    try {
      if (secret) {
        try {
          accounts = await readAccounts(secret);
        } catch (error) {
          if (!(error instanceof AccountVaultExpiredError)) throw error;
          clearAccountVaultCookie(req, res);
          secret = null;
        }
      }
      if (!secret) {
        const session = readTelegramSession(req);
        if (!session) return sendJson(res, 200, { accounts: [], limit: MAX_TELEGRAM_ACCOUNTS });
        let client: TelegramClient | null;
        try {
          client = await createTelegramClient(session);
          if (!(await client.checkAuthorization())) return sendJson(res, 401, { error: "Sign in to Telegram first." });
          const user = serializeUser(await client.getMe());
          if (!user?.id) throw new Error("Account verification failed.");
          secret = newVaultSecret();
          const account = { user, session: client.session.save() };
          await updateAccounts(secret, () => [account], true);
          accounts = [account];
          setAccountVaultSecret(req, res, secret);
        } finally {
          await disconnectTelegramClient(client);
        }
      }
      accounts ??= await readAccounts(secret);
      return sendJson(res, 200, { accounts: accounts.map(({ user }) => user), limit: MAX_TELEGRAM_ACCOUNTS });
    } catch {
      return sendJson(res, 503, { error: "Saved account storage could not be reached. Your current Telegram session is unaffected. Try again." });
    }
  }

  if (action === "switchAccount") {
    const secret = readAccountVaultSecret(req);
    const accountId = typeof body.accountId === "string" ? body.accountId : "";
    if (!isVaultSecret(secret) || !/^\d{1,32}$/.test(accountId)) return sendJson(res, 401, { error: "Account not available." });
    let client: TelegramClient | null;
    try {
      const account = (await readAccounts(secret)).find((item) => item.user.id === accountId);
      if (!account) return sendJson(res, 404, { error: "Account not available." });
      client = await createTelegramClient(account.session);
      if (!(await client.checkAuthorization())) return sendJson(res, 401, { error: "This Telegram session has expired. Sign in again." });
      const user = serializeUser(await client.getMe());
      if (!user || user.id !== accountId) return sendJson(res, 401, { error: "Account verification failed." });
      const session = client.session.save();
      await updateAccounts(secret, (accounts) => {
        if (!accounts.some((item) => item.user.id === accountId)) throw new Error("Account no longer available.");
        return saveAccount(accounts, { user, session });
      });
      setAccountVaultSecret(req, res, secret);
      setTelegramSession(req, res, session);
      clearPendingLoginCookie(req, res);
      return sendJson(res, 200, { success: true, user });
    } catch {
      return sendJson(res, 503, { error: "Could not switch accounts. Try again shortly." });
    } finally {
      await disconnectTelegramClient(client);
    }
  }

  if (action === "removeAccount") {
    const secret = readAccountVaultSecret(req);
    const accountId = typeof body.accountId === "string" ? body.accountId : "";
    if (!isVaultSecret(secret) || !/^\d{1,32}$/.test(accountId)) return sendJson(res, 401, { error: "Account not available." });
    let targetClient: TelegramClient | null;
    let currentClient: TelegramClient | null;
    try {
      const account = (await readAccounts(secret)).find((item) => item.user.id === accountId);
      if (!account) return sendJson(res, 404, { error: "Account not available." });
      const currentSession = readTelegramSession(req);
      let isCurrent = currentSession === account.session;
      if (currentSession && !isCurrent) {
        currentClient = await createTelegramClient(currentSession);
        const currentUser = serializeUser(await currentClient.getMe());
        if (!currentUser?.id) throw new Error("Could not verify the current account.");
        isCurrent = currentUser.id === accountId;
      }
      const remaining = await updateAccounts(secret, (items) => items.filter((item) => item.user.id !== accountId));
      if (remaining.length === 0) clearAccountVaultCookie(req, res);
      if (isCurrent) clearTelegramCookies(req, res);
      try {
        targetClient = await createTelegramClient(account.session);
        await targetClient.invoke(new Api.auth.LogOut());
      } catch {
        // Removing a saved session must work even if it has expired.
      }
      return sendJson(res, 200, { success: true, wasCurrent: isCurrent });
    } catch {
      return sendJson(res, 503, { error: "Could not remove this account. Try again shortly." });
    } finally {
      await disconnectTelegramClient(targetClient);
      await disconnectTelegramClient(currentClient);
    }
  }

  if (action === "session") {
    const session = readTelegramSession(req);
    if (!session) return sendJson(res, 200, { authorized: false });

    let client: TelegramClient | null;
    try {
      client = await createTelegramClient(session);
      const authorized = await client.checkAuthorization();
      if (!authorized) {
        clearTelegramCookies(req, res);
        return sendJson(res, 200, { authorized: false });
      }
      const user = await client.getMe();
      setTelegramSession(req, res, client.session.save());
      return sendJson(res, 200, { authorized: true, user: serializeUser(user) });
    } catch (error) {
      clearTelegramCookies(req, res);
      return sendJson(res, 200, { authorized: false, error: publicTelegramError(error) });
    } finally {
      await disconnectTelegramClient(client);
    }
  }

  if (action === "logout") {
    const session = readTelegramSession(req);
    const secret = readAccountVaultSecret(req);
    let client: TelegramClient | null;
    try {
      if (secret) {
        if (!isVaultSecret(secret) || !session) return sendJson(res, 401, { error: "Account not available." });
        const accounts = await readAccounts(secret);
        let account = accounts.find((item) => item.session === session);
        if (!account) {
          client = await createTelegramClient(session);
          const user = serializeUser(await client.getMe());
          account = accounts.find((item) => item.user.id === user?.id);
        }
        if (!account) return sendJson(res, 409, { error: "Could not identify this account. Try again." });
        const accountId = account.user.id;
        const remaining = await updateAccounts(secret, (items) => items.filter((item) => item.user.id !== accountId));
        if (remaining.length === 0) clearAccountVaultCookie(req, res);
      }
      try {
        if (session) {
          client ||= await createTelegramClient(session);
          await client.invoke(new Api.auth.LogOut());
        }
      } catch {
        // Clearing the browser session does not depend on Telegram being reachable.
      }
      clearTelegramCookies(req, res);
      return sendJson(res, 200, { success: true });
    } catch {
      return sendJson(res, 503, { error: "Could not remove this account. Try again shortly." });
    } finally {
      await disconnectTelegramClient(client);
    }
  }

  return sendJson(res, 400, { error: "That Telegram authentication action is not supported." });
}
