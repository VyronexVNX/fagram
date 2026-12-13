import type { IncomingMessage, ServerResponse } from "node:http";
import { NewMessage } from "telegram/events/index.js";
import { checkTelegramRealtimeRateLimit } from "../server/telegram-rate-limit.js";
import {
  createTelegramClient,
  disconnectTelegramClient,
  isSameOrigin,
  publicTelegramError,
  readTelegramSession,
  serializeMessage,
  serializeUpdate,
  serializeUser,
} from "../server/telegram.js";
import { getTelegramConfig, refreshTelegramConfig } from "../server/telegram-config.js";
import { sendTelegramPush } from "../server/web-push.js";

export const config = { maxDuration: 60 };

const MAX_CONNECTION_MS = 45_000;
const HEARTBEAT_MS = 15_000;
type ApiRequest = IncomingMessage & { method?: string };

function isSameOriginSse(req: IncomingMessage) {
  if (isSameOrigin(req)) return true;
  const host = req.headers.host?.trim().toLowerCase();
  const referer = req.headers.referer;
  if (!host || typeof referer !== "string") return false;
  try {
    const parsed = new URL(referer);
    const secure = process.env.NODE_ENV !== "production" || parsed.protocol === "https:";
    return secure && parsed.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

function beginStream(res: ServerResponse) {
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write(": stream-open\n\n");
}

function sendEvent(res: ServerResponse, value: unknown) {
  if (!res.destroyed && !res.writableEnded) res.write(`data: ${JSON.stringify(value, (_key, entry) => typeof entry === "bigint" ? entry.toString() : entry)}\n\n`);
}

function sendStreamError(res: ServerResponse, message: string) {
  beginStream(res);
  sendEvent(res, { type: "error", error: message });
  res.end();
}

export default async function handler(req: ApiRequest, res: ServerResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.statusCode = 405;
    res.end("Method not allowed.");
    return;
  }
  if (!isSameOriginSse(req)) {
    res.statusCode = 403;
    res.end("Request origin was rejected.");
    return;
  }

  const session = readTelegramSession(req);
  if (!session) return sendStreamError(res, "Your Telegram session has expired. Sign in again.");

  try {
    const retryAfter = await checkTelegramRealtimeRateLimit(req, session);
    if (retryAfter !== null) return sendStreamError(res, "Too many Telegram connections. Wait before trying again.");
  } catch {
    return sendStreamError(res, "Telegram is temporarily unavailable. Try again shortly.");
  }

  beginStream(res);
  let client: Awaited<ReturnType<typeof createTelegramClient>> | null = null;
  let messageBuilder: NewMessage | null = null;
  let messageHandler: ((event: { message?: unknown }) => void) | null = null;
  let updateHandler: ((update: unknown) => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;
  let cleaned = false;
  let clientClosed = false;

  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    if (heartbeat) clearInterval(heartbeat);
    if (closeTimer) clearTimeout(closeTimer);
    if (client && messageHandler && messageBuilder) {
      try { client.removeEventHandler(messageHandler, messageBuilder); } catch { /* The stream may already be closed. */ }
    }
    if (client && updateHandler) {
      try { client.removeEventHandler(updateHandler); } catch { /* The stream may already be closed. */ }
    }
    await disconnectTelegramClient(client);
    client = null;
  };

  res.once("close", () => {
    clientClosed = true;
    void cleanup();
  });

  try {
    client = await createTelegramClient(session);
    if (clientClosed || res.destroyed || res.writableEnded) {
      await disconnectTelegramClient(client);
      client = null;
      return;
    }
    if (!(await client.checkAuthorization())) {
      sendEvent(res, { type: "error", error: "Your Telegram session has expired. Sign in again." });
      res.end();
      return void await cleanup();
    }

    const activeClient = client;
    const user = await activeClient.getMe();
    const accountId = String(user.id);
    messageHandler = (event: { message?: unknown }) => {
      const message = serializeMessage(event.message);
      sendEvent(res, { type: "newMessage", message });
      if (message && !message.out) {
        void sendTelegramPush(accountId, {
          title: message.senderName || "Telegram",
          body: message.content || (message.mediaKind ? "Sent an attachment" : "New message"),
          peerId: String(message.peerId ?? ""),
        }).catch(() => {});
      }
    };
    updateHandler = (update: any) => {
      if (update?.className === "UpdateConfig") void refreshTelegramConfig(client).catch(() => {});
      sendEvent(res, { type: "rawUpdate", update: serializeUpdate(update) });
    };
    messageBuilder = new NewMessage({});
    client.addEventHandler(messageHandler, messageBuilder);
    client.addEventHandler(updateHandler);
    void getTelegramConfig(client).catch(() => {});

    sendEvent(res, { type: "ready", user: serializeUser(user) });
    heartbeat = setInterval(() => {
      if (!res.writableEnded) res.write(": keep-alive\n\n");
    }, HEARTBEAT_MS);
    closeTimer = setTimeout(() => {
      sendEvent(res, { type: "reconnect" });
      res.end();
      void cleanup();
    }, MAX_CONNECTION_MS);
  } catch (error) {
    sendEvent(res, { type: "error", error: publicTelegramError(error) });
    res.end();
    await cleanup();
  }
}
