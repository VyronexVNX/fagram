import { createServer } from "node:http";
import { NewMessage } from "telegram/events/index.js";
import type { TelegramClient } from "telegram";
import { WebSocket, WebSocketServer } from "ws";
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
import { runTelegramAction } from "../server/telegram-actions.js";
import { getTelegramConfig, refreshTelegramConfig } from "../server/telegram-config.js";
import { checkTelegramRealtimeRateLimit } from "../server/telegram-rate-limit.js";
import { sendTelegramPush } from "../server/web-push.js";

const MAX_IN_FLIGHT_ACTIONS = 8;
const MAX_ACTIONS_PER_CONNECTION_PER_MINUTE = 90;
const RATE_WINDOW_MS = 60_000;

const server = createServer((_req, res) => {
  res.statusCode = 426;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.end("WebSocket upgrade required.");
});

export const webSockets = new WebSocketServer({
  noServer: true,
  maxPayload: 5 * 1024 * 1024,
  verifyClient: (info, done) => {
    if (!isSameOrigin(info.req)) return done(false, 403, "Forbidden");
    done(true);
  },
});

webSockets.on("connection", (socket, incomingRequest) => {
  let client: TelegramClient | null = null;
  let authenticated = false;
  let activeSession: string | null = null;
  let pushAccountId: string | null = null;
  let newMessageHandler: ((event: unknown) => void) | null = null;
  let newMessageBuilder: NewMessage | null = null;
  let rawUpdateHandler: ((event: unknown) => void) | null = null;
  let closePromise: Promise<void> | null = null;
  let actionWindowStartedAt = Date.now();
  let actionsInWindow = 0;
  let inFlightActions = 0;
  const activeRequestIds = new Set<string>();

  const send = (value: unknown) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(value));
  };

  const closeClient = () => {
    if (closePromise) return closePromise;
    closePromise = (async () => {
      authenticated = false;
      activeSession = null;
      if (client && newMessageHandler) {
        try {
          if (newMessageBuilder) client.removeEventHandler(newMessageHandler, newMessageBuilder);
        } catch {
          // The event handler may already have been removed.
        }
      }
      if (client && rawUpdateHandler) {
        try {
          client.removeEventHandler(rawUpdateHandler);
        } catch {
          // The event handler may already have been removed.
        }
      }
      await disconnectTelegramClient(client);
      client = null;
    })();
    return closePromise;
  };

  socket.on("message", (data, isBinary) => {
    if (isBinary || !client || !authenticated) {
      socket.close(1008, "Authenticate before sending requests.");
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(data.toString());
    } catch {
      socket.close(1007, "Invalid request.");
      return;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      socket.close(1008, "Invalid request.");
      return;
    }

    const request = parsed as Record<string, unknown>;
    const requestId = request.id;
    const action = request.action;
    const rawPayload = request.payload;
    if (
      request.type !== "request" ||
      typeof requestId !== "string" ||
      requestId.length === 0 ||
      requestId.length > 96 ||
      typeof action !== "string" ||
      action.length === 0 ||
      action.length > 64 ||
      (rawPayload !== undefined && rawPayload !== null &&
        (typeof rawPayload !== "object" || Array.isArray(rawPayload)))
    ) {
      socket.close(1008, "Invalid request.");
      return;
    }
    if (activeRequestIds.has(requestId)) {
      socket.close(1008, "Duplicate request id.");
      return;
    }

    const now = Date.now();
    if (now - actionWindowStartedAt >= RATE_WINDOW_MS) {
      actionWindowStartedAt = now;
      actionsInWindow = 0;
    }
    if (actionsInWindow >= MAX_ACTIONS_PER_CONNECTION_PER_MINUTE) {
      send({
        type: "response",
        id: requestId,
        success: false,
        error: "Too many Telegram actions. Wait before trying again.",
        retryAfter: Math.max(1, Math.ceil((actionWindowStartedAt + RATE_WINDOW_MS - now) / 1000)),
      });
      return;
    }
    actionsInWindow += 1;

    if (inFlightActions >= MAX_IN_FLIGHT_ACTIONS) {
      send({ type: "response", id: requestId, success: false, error: "Too many simultaneous Telegram actions." });
      return;
    }

    const payload = rawPayload && typeof rawPayload === "object"
      ? rawPayload as Record<string, unknown>
      : {};
    activeRequestIds.add(requestId);
    inFlightActions += 1;

    void (async () => {
      try {
        const retryAfter = await checkTelegramRealtimeRateLimit(incomingRequest, activeSession || "");
        if (retryAfter !== null) {
          send({
            type: "response",
            id: requestId,
            success: false,
            error: "Too many Telegram actions. Wait before trying again.",
            retryAfter,
          });
          return;
        }

        const result = await runTelegramAction(client, action, payload);
        send({ type: "response", id: requestId, success: true, result });
      } catch (error) {
        send({
          type: "response",
          id: requestId,
          success: false,
          error: publicTelegramError(error),
        });
      } finally {
        activeRequestIds.delete(requestId);
        inFlightActions -= 1;
      }
    })();
  });

  socket.once("close", () => void closeClient());
  socket.once("error", () => void closeClient());

  void (async () => {
    const session = readTelegramSession(incomingRequest);
    if (!session) {
      socket.close(4401, "Not authenticated.");
      return;
    }

    activeSession = session;
    client = await createTelegramClient(session);
    if (socket.readyState !== WebSocket.OPEN) {
      await disconnectTelegramClient(client);
      client = null;
      return;
    }
    if (!(await client.checkAuthorization())) {
      socket.close(4401, "Not authenticated.");
      await closeClient();
      return;
    }
    authenticated = true;

    const currentUser = await client.getMe();
    pushAccountId = String(currentUser.id);
    newMessageHandler = (event: unknown) => {
      const message = serializeMessage((event as { message?: unknown } | null)?.message);
      send({ type: "newMessage", message });
      if (pushAccountId && message && !message.out) {
        void sendTelegramPush(pushAccountId, {
          title: message.senderName || "Telegram",
          body: message.content || (message.mediaKind ? "Sent an attachment" : "New message"),
          peerId: String(message.peerId ?? ""),
        }).catch(() => {});
      }
    };
    rawUpdateHandler = (update: unknown) => {
      if ((update as { className?: unknown } | null)?.className === "UpdateConfig") void refreshTelegramConfig(client).catch(() => {});
      send({ type: "rawUpdate", update: serializeUpdate(update) });
    };
    newMessageBuilder = new NewMessage({});
    client.addEventHandler(newMessageHandler, newMessageBuilder);
    client.addEventHandler(rawUpdateHandler);
    void getTelegramConfig(client).catch(() => {});

    send({ type: "ready", user: serializeUser(currentUser) });
  })().catch(async (error) => {
    send({ type: "error", error: publicTelegramError(error) });
    if (socket.readyState === WebSocket.OPEN) socket.close(1011, "Telegram connection failed.");
    await closeClient();
  });
});

server.on("upgrade", (request, socket, head) => {
  let pathname: string;
  try {
    pathname = new URL(request.url || "/", "http://localhost").pathname;
  } catch {
    socket.destroy();
    return;
  }
  if (pathname !== "/api/telegram-ws") {
    socket.destroy();
    return;
  }
  webSockets.handleUpgrade(request, socket, head, (ws) => webSockets.emit("connection", ws, request));
});

export default server;
