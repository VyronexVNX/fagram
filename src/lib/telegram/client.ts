import { apiCredentials, apiUrl, apiWebSocketUrl } from "@/lib/api";

export type ConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

export class TelegramBackendUnavailableError extends Error {
  constructor() {
    super("The Telegram sign-in service could not be reached. Check your connection and try again.");
    this.name = "TelegramBackendUnavailableError";
  }
}

export type TelegramAccount = {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
};

export type TelegramMessageEvent = {
  type?: "reconnected";
  message?: Record<string, unknown>;
  [key: string]: unknown;
};

export type TelegramRawUpdate = {
  className?: string;
  peer?: unknown;
  userId?: unknown;
  chatId?: unknown;
  channelId?: unknown;
  [key: string]: unknown;
};

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
};

let connectionState: ConnectionState = "disconnected";
let socket: WebSocket | null = null;
let socketReady: Promise<WebSocket> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;
let hasConnectedOnce = false;
let requestSequence = 0;

const stateListeners = new Set<(state: ConnectionState) => void>();
const newMessageListeners = new Set<(event: TelegramMessageEvent) => void>();
const rawUpdateListeners = new Set<(update: TelegramRawUpdate) => void>();
const pendingRequests = new Map<string, PendingRequest>();

function setConnectionState(next: ConnectionState) {
  if (connectionState === next) return;
  connectionState = next;
  for (const listener of stateListeners) {
    try {
      listener(next);
    } catch {
      // A component listener must not interrupt other listeners.
    }
  }
}

export function getConnectionState() {
  return connectionState;
}

export function onConnectionState(listener: (state: ConnectionState) => void) {
  stateListeners.add(listener);
  listener(connectionState);
  return () => {
    stateListeners.delete(listener);
  };
}

function hasRealtimeSubscribers() {
  return newMessageListeners.size > 0 || rawUpdateListeners.size > 0;
}

function dispatchNewMessage(event: TelegramMessageEvent) {
  for (const listener of newMessageListeners) {
    try {
      listener(event);
    } catch {
      // Listener failures are isolated from the WebSocket connection.
    }
  }
}

function dispatchRawUpdate(update: TelegramRawUpdate) {
  for (const listener of rawUpdateListeners) {
    try {
      listener(update);
    } catch {
      // Listener failures are isolated from the WebSocket connection.
    }
  }
}

function hydrateMessage(message: unknown): unknown {
  if (!message || typeof message !== "object") return message;
  const record = message as Record<string, unknown>;
  return {
    ...record,
    timestamp: new Date(Number(record.timestamp) || 0),
  };
}

function rejectPendingRequests(message: string) {
  for (const [id, pending] of pendingRequests) {
    clearTimeout(pending.timeout);
    pending.reject(new Error(message));
    pendingRequests.delete(id);
  }
}

function scheduleReconnect() {
  if (reconnectTimer || !hasRealtimeSubscribers()) return;
  const delay = Math.min(30_000, 1_000 * 2 ** Math.min(reconnectAttempt, 5));
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void ensureSocket().catch(() => scheduleReconnect());
  }, delay);
}

function ensureSocket(): Promise<WebSocket> {
  if (socket?.readyState === WebSocket.OPEN && connectionState === "connected") {
    return Promise.resolve(socket);
  }
  if (socketReady) return socketReady;
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Telegram realtime is only available in a browser."));
  }

  setConnectionState(hasConnectedOnce ? "reconnecting" : "connecting");
  const nextSocket = new WebSocket(apiWebSocketUrl("/api/telegram-ws"));
  socket = nextSocket;
  let settled = false;

  const connection = new Promise<WebSocket>((resolve, reject) => {
    const readyTimeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("Telegram realtime connection timed out."));
      nextSocket.close();
    }, 25_000);

    nextSocket.addEventListener("message", (event) => {
      let message: Record<string, unknown>;
      try {
        const parsed: unknown = JSON.parse(String(event.data));
        if (!parsed || typeof parsed !== "object") return;
        message = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      if (message.type === "ready") {
        const reconnected = hasConnectedOnce;
        hasConnectedOnce = true;
        reconnectAttempt = 0;
        setConnectionState("connected");
        if (!settled) {
          settled = true;
          clearTimeout(readyTimeout);
          resolve(nextSocket);
        }
        if (reconnected) dispatchNewMessage({ type: "reconnected" });
        return;
      }

      if (message.type === "newMessage") {
        const hydrated = hydrateMessage(message.message);
        dispatchNewMessage({
          message: hydrated && typeof hydrated === "object" ? hydrated as Record<string, unknown> : undefined,
        });
        return;
      }

      if (message.type === "rawUpdate") {
        dispatchRawUpdate(message.update);
        return;
      }

      if (message.type === "response" && typeof message.id === "string") {
        const pending = pendingRequests.get(message.id);
        if (!pending) return;
        clearTimeout(pending.timeout);
        pendingRequests.delete(message.id);
        if (message.success) pending.resolve(message.result);
        else pending.reject(new Error(typeof message.error === "string" ? message.error : "Telegram request failed."));
        return;
      }

      if (message.type === "error") {
        const error = new Error(typeof message.error === "string" ? message.error : "Telegram connection failed.");
        if (!settled) {
          settled = true;
          clearTimeout(readyTimeout);
          reject(error);
        }
        setConnectionState("error");
      }
    });

    nextSocket.addEventListener("close", (event) => {
      clearTimeout(readyTimeout);
      if (!settled) {
        settled = true;
        reject(new Error(event.code === 4401 ? "Your Telegram session has expired. Sign in again." : "Telegram realtime connection closed."));
      }
      if (socket === nextSocket) {
        socket = null;
        socketReady = null;
      }
      rejectPendingRequests("Telegram connection closed before the request completed.");

      if (event.code === 4401 || event.code === 4403) {
        setConnectionState("error");
      } else if (hasRealtimeSubscribers()) {
        setConnectionState("reconnecting");
        scheduleReconnect();
      } else {
        setConnectionState("disconnected");
      }
    });

    nextSocket.addEventListener("error", () => {
      if (!settled) {
        settled = true;
        clearTimeout(readyTimeout);
        reject(new Error("Could not reach the Telegram realtime service."));
      }
    });
  });

  socketReady = connection;
  connection.catch(() => {
    if (socketReady === connection) socketReady = null;
  });
  return connection;
}

export async function requestTelegram<T = unknown>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const activeSocket = await ensureSocket();
  const id = `${Date.now().toString(36)}-${(++requestSequence).toString(36)}`;

  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error("Telegram request timed out. Check the conversation before retrying."));
    }, 45_000);

    pendingRequests.set(id, { resolve: (value) => resolve(value as T), reject, timeout });
    try {
      activeSocket.send(JSON.stringify({ type: "request", id, action, payload }));
    } catch {
      clearTimeout(timeout);
      pendingRequests.delete(id);
      reject(new Error("Telegram connection is unavailable."));
    }
  });
}

export async function requestTelegramAuth<T = unknown>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl("/api/telegram-auth"), {
      method: "POST",
      credentials: apiCredentials(),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch {
    throw new TelegramBackendUnavailableError();
  }

  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object") throw new TelegramBackendUnavailableError();
  const authPayload = data as Record<string, unknown>;
  if (!response.ok) throw new Error(typeof authPayload.error === "string" ? authPayload.error : "Telegram authentication failed.");
  return data as T;
}

export function getTelegramSession() {
  return requestTelegramAuth<{ authorized: boolean; user?: TelegramAccount; error?: string }>("session");
}

export async function subscribeNewMessages(listener: (event: TelegramMessageEvent) => void): Promise<() => void> {
  newMessageListeners.add(listener);
  void ensureSocket().catch(() => {});
  return () => {
    newMessageListeners.delete(listener);
    if (!hasRealtimeSubscribers() && pendingRequests.size === 0) closeRealtime();
  };
}

export async function subscribeRawUpdates(listener: (update: TelegramRawUpdate) => void): Promise<() => void> {
  rawUpdateListeners.add(listener);
  void ensureSocket().catch(() => {});
  return () => {
    rawUpdateListeners.delete(listener);
    if (!hasRealtimeSubscribers() && pendingRequests.size === 0) closeRealtime();
  };
}

export function reloadForAccountChange() {
  closeRealtime();
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("fagram-account-change");
    channel.postMessage("changed");
    channel.close();
  }
  window.location.reload();
}

export function closeRealtime() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  const activeSocket = socket;
  socket = null;
  socketReady = null;
  hasConnectedOnce = false;
  reconnectAttempt = 0;
  rejectPendingRequests("Telegram connection closed.");
  if (activeSocket && activeSocket.readyState < WebSocket.CLOSING) {
    activeSocket.close(1000, "Signed out.");
  }
  setConnectionState("disconnected");
}
