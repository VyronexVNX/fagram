import type { IncomingMessage, ServerResponse } from "node:http";
import { Api } from "telegram";
import {
  checkTelegramAuthRateLimit,
  type TelegramAuthRateLimitAction,
} from "../server/telegram-rate-limit.js";
import { computeCheck } from "telegram/Password.js";
import {
  clearPendingLoginCookie,
  clearTelegramCookies,
  createTelegramClient,
  disconnectTelegramClient,
  isSameOrigin,
  publicTelegramError,
  readJsonBody,
  readPendingLogin,
  readTelegramSession,
  sendJson,
  setPendingLogin,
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
    if (await enforceAuthRateLimit(req, res, "sendCode", phone)) return;

    let client: any;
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

    let client: any;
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

      const user = await client.getMe();
      setTelegramSession(req, res, client.session.save());
      clearPendingLoginCookie(req, res);
      return sendJson(res, 200, { success: true, user: serializeUser(user) });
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

    let client: any;
    try {
      client = await createTelegramClient(pending.session);
      const passwordInfo = await client.invoke(new Api.account.GetPassword());
      const passwordCheck = await computeCheck(passwordInfo, password);
      await client.invoke(new Api.auth.CheckPassword({ password: passwordCheck }));
      const user = await client.getMe();
      setTelegramSession(req, res, client.session.save());
      clearPendingLoginCookie(req, res);
      return sendJson(res, 200, { success: true, user: serializeUser(user) });
    } catch (error) {
      return sendJson(res, 400, { error: publicTelegramError(error) });
    } finally {
      await disconnectTelegramClient(client);
    }
  }

  if (action === "session") {
    const session = readTelegramSession(req);
    if (!session) return sendJson(res, 200, { authorized: false });

    let client: any;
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
    let client: any;
    try {
      if (session) {
        client = await createTelegramClient(session);
        await client.invoke(new Api.auth.LogOut());
      }
    } catch {
      // Clear the local session even if Telegram is unavailable.
    } finally {
      await disconnectTelegramClient(client);
      clearTelegramCookies(req, res);
    }
    return sendJson(res, 200, { success: true });
  }

  return sendJson(res, 400, { error: "That Telegram authentication action is not supported." });
}
