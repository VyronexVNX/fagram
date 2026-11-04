import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import type { Plugin } from "vite";

const AUTH_PATH = "/api/telegram-auth";
const WEBSOCKET_PATH = "/api/telegram-ws";

function requestPath(request: IncomingMessage) {
  return new URL(request.url || "/", "http://localhost").pathname;
}

function sendUnavailable(response: ServerResponse) {
  if (response.writableEnded) return;
  if (response.headersSent) {
    response.destroy();
    return;
  }

  response.statusCode = 503;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store, max-age=0");
  response.end(JSON.stringify({ error: "Telegram sign-in is temporarily unavailable. Try again shortly." }));
}

function sendUpgradeUnavailable(socket: Duplex) {
  if (socket.destroyed) return;
  socket.end("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
}

export function telegramDevApiPlugin(): Plugin {
  return {
    name: "fagram-telegram-dev-api",
    configureServer(viteServer) {
      viteServer.middlewares.use((request, response, next) => {
        let pathname: string;
        try {
          pathname = requestPath(request);
        } catch {
          return next();
        }

        if (pathname !== AUTH_PATH && pathname !== WEBSOCKET_PATH) return next();

        void viteServer
          .ssrLoadModule(pathname === AUTH_PATH ? "/api/telegram-auth.ts" : "/api/telegram-ws.ts")
          .then(({ default: route }) => {
            if (pathname === AUTH_PATH) {
              return (route as (req: IncomingMessage, res: ServerResponse) => unknown)(request, response);
            }
            return (route as Server).emit("request", request, response);
          })
          .catch(() => sendUnavailable(response));
      });

      const httpServer = viteServer.httpServer;
      if (!httpServer) return;

      const handleUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
        let pathname: string;
        try {
          pathname = requestPath(request);
        } catch {
          socket.destroy();
          return;
        }
        if (pathname !== WEBSOCKET_PATH) return;

        void viteServer
          .ssrLoadModule("/api/telegram-ws.ts")
          .then(({ default: route }) => {
            (route as Server).emit("upgrade", request, socket, head);
          })
          .catch(() => sendUpgradeUnavailable(socket));
      };

      httpServer.on("upgrade", handleUpgrade);
      httpServer.once("close", () => httpServer.off("upgrade", handleUpgrade));
    },
  };
}
