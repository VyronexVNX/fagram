import type { IncomingMessage, ServerResponse } from "node:http";
import { Api } from "telegram";
import { computeCheck } from "telegram/Password";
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
} from "../server/telegram";

type ApiRequest = IncomingMessage & { method?: string; body?: unknown };

type RateLimit = { count: number; resetAt: number };
const sendCodeAttempts = new Map<string, RateLimit>();

function clientIp(req: IncomingMessage) {
  const forwarded = req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  return req.socket.remoteAddress || "unknown";
}

function allowCodeRequest(ip: string) {
  const now = Date.now();
  const current = sendCodeAttempts.get(ip);
  if (!current || current.resetAt <= now) {
    sendCodeAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (current.count >= 5) return false;
  current.count += 1;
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

  let body: Record<string, any>;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "The request body is invalid." });
  }

  const action = String(body.action || "");
  if (action === "sendCode") {
    const phone = String(body.phone || "").trim().replace(/[\s()-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return sendJson(res, 400, { error: "Enter a valid international phone number." });
    }
    if (!allowCodeRequest(clientIp(req))) {
      return sendJson(res, 429, { error: "Too many code requests. Wait 15 minutes and try again." });
    }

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
    const code = String(body.code || "").trim();
    const pending = readPendingLogin(req);
    if (!validPending(pending)) {
      return sendJson(res, 400, { error: "Request a new Telegram login code first." });
    }
    if (!/^\d{4,8}$/.test(code)) {
      return sendJson(res, 400, { error: "Enter the code Telegram sent you." });
    }

    let client: any;
    try {
      client = await createTelegramClient(pending.session);
      try {
        await client.invoke(new Api.auth.SignIn({
          phoneNumber: pending.phone,
          phoneCodeHash: pending.phoneCodeHash,
          phoneCode: code,
        }));
      } catch (error) {
        if (telegramErrorCode(error).includes("SESSION_PASSWORD_NEEDED")) {
          setPendingLogin(req, res, { ...pending, session: client.session.save() });
          return sendJson(res, 200, { success: false, needsPassword: true });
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
