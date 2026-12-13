import type { Plugin, ViteDevServer } from "vite";
import type { WebSocket as TelegramWebSocket } from "ws";
import path from "node:path";
import createJiti from "jiti";

// The preview runtime throws on localStorage access; GramJS reads it to cache its schema.
function ensureMemoryLocalStorage() {
  try {
    const storageHost = globalThis as typeof globalThis & { localStorage?: { length: number } };
    void storageHost.localStorage?.length;
    return;
  } catch {
    // fall through to the in-memory shim
  }
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      get length() { return data.size; },
      key: (i: number) => [...data.keys()][i] ?? null,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, String(v)),
      removeItem: (k: string) => void data.delete(k),
      clear: () => data.clear(),
    },
  });
}
ensureMemoryLocalStorage();

const load = createJiti(__filename, { interopDefault: false, cache: false });
const apiFile = (name: string) => load(path.resolve(__dirname, "api", name));

// Runs the /api Telegram server functions inside the Vite dev server so the preview can sign in.
export function telegramDevApi(): Plugin {
  return {
    name: "fagram-telegram-dev-api",
    apply: "serve",
    configureServer(server: ViteDevServer) {
      server.middlewares.use("/api/telegram-auth", async (req, res) => {
        try {
          const mod = apiFile("telegram-auth.ts");
          await mod.default(req, res);
        } catch (error) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: error instanceof Error ? error.message : "Server error" }));
        }
      });
      server.middlewares.use("/api/telegram-push", async (req, res) => {
        try {
          const mod = apiFile("telegram-push.ts");
          await mod.default(req, res);
        } catch {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Web Push is temporarily unavailable." }));
        }
      });
      server.middlewares.use("/api/browser-search", async (req, res) => {
        try {
          const mod = apiFile("browser-search.ts");
          await mod.default(req, res);
        } catch {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Search is temporarily unavailable." }));
        }
      });
      server.middlewares.use("/api/ai-assistant", async (req, res) => {
        try {
          const mod = apiFile("ai-assistant.ts");
          await mod.default(req, res);
        } catch {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "AI is temporarily unavailable." }));
        }
      });
      server.httpServer?.on("upgrade", async (req, socket, head) => {
        if (!req.url?.startsWith("/api/telegram-ws")) return;
        try {
          const mod = apiFile("telegram-ws.ts");
          mod.webSockets.handleUpgrade(req, socket, head, (ws: TelegramWebSocket) => mod.webSockets.emit("connection", ws, req));
        } catch {
          socket.destroy();
        }
      });
    },
  };
}
