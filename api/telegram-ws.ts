import { createServer } from "node:http";
import { NewMessage } from "telegram/events/index.js";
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

webSockets.on("connection", (socket, request) => {
  let client: any = null;
  let newMessageHandler: ((event: any) => void) | null = null;
  let newMessageBuilder: NewMessage | null = null;
  let rawUpdateHandler: ((event: any) => void) | null = null;
  let closePromise: Promise<void> | null = null;

  const send = (value: unknown) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(value));
  };

  const closeClient = () => {
    if (closePromise) return closePromise;
    closePromise = (async () => {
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
    if (isBinary || !client) {
      socket.close(1003, "JSON messages are required.");
      return;
    }

    let request: any;
    try {
      request = JSON.parse(data.toString());
    } catch {
      socket.close(1007, "Invalid request.");
      return;
    }

    if (
      request?.type !== "request" ||
      typeof request.id !== "string" ||
      request.id.length > 96 ||
      typeof request.action !== "string"
    ) {
      socket.close(1008, "Invalid request.");
      return;
    }

    void runTelegramAction(client, request.action, request.payload || {})
      .then((result) => send({ type: "response", id: request.id, success: true, result }))
      .catch((error) => send({
        type: "response",
        id: request.id,
        success: false,
        error: publicTelegramError(error),
      }));
  });

  socket.once("close", () => void closeClient());
  socket.once("error", () => void closeClient());

  void (async () => {
    const session = readTelegramSession(request);
    if (!session) {
      socket.close(4401, "Not authenticated.");
      return;
    }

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

    newMessageHandler = (event: any) => {
      send({ type: "newMessage", message: serializeMessage(event.message) });
    };
    rawUpdateHandler = (update: any) => {
      send({ type: "rawUpdate", update: serializeUpdate(update) });
    };
    newMessageBuilder = new NewMessage({});
    client.addEventHandler(newMessageHandler, newMessageBuilder);
    client.addEventHandler(rawUpdateHandler);

    send({ type: "ready", user: serializeUser(await client.getMe()) });
  })().catch(async (error) => {
    send({ type: "error", error: publicTelegramError(error) });
    if (socket.readyState === WebSocket.OPEN) socket.close(1011, "Telegram connection failed.");
    await closeClient();
  });
});

server.on("upgrade", (request, socket, head) => {
  webSockets.handleUpgrade(request, socket, head, (ws) => webSockets.emit("connection", ws, request));
});

export default server;
