import { supabase } from "@/integrations/supabase/client";

type TelegramClient = any;

const SESSION_KEY = "fagram_tg_session";

let clientPromise: Promise<TelegramClient> | null = null;
let cachedConfig: { apiId: number; apiHash: string } | null = null;

export type ConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

let connectionState: ConnectionState = "disconnected";
const stateListeners = new Set<(s: ConnectionState) => void>();

export function getConnectionState(): ConnectionState {
  return connectionState;
}

export function onConnectionState(cb: (s: ConnectionState) => void): () => void {
  stateListeners.add(cb);
  cb(connectionState);
  return () => stateListeners.delete(cb);
}

function setConnectionState(s: ConnectionState) {
  if (connectionState === s) return;
  connectionState = s;
  stateListeners.forEach((cb) => {
    try {
      cb(s);
    } catch {
      /* ignore */
    }
  });
}

async function fetchConfig(): Promise<{ apiId: number; apiHash: string }> {
  if (cachedConfig) return cachedConfig;
  const { data, error } = await supabase.functions.invoke("telegram-api", {
    body: { action: "getConfig" },
  });
  if (error || !data?.success) {
    throw new Error(data?.error || error?.message || "Failed to load Telegram config");
  }
  const apiId = Number(data.apiId);
  const apiHash = typeof data.apiHash === "string" ? data.apiHash.trim() : "";
  if (!Number.isSafeInteger(apiId) || apiId <= 0 || !apiHash) {
    throw new Error("Telegram API credentials are invalid");
  }
  cachedConfig = { apiId, apiHash };
  return cachedConfig;
}

export function getSavedSession(): string {
  return localStorage.getItem(SESSION_KEY) || "";
}

export function saveSession(client: TelegramClient) {
  const s = (client.session as StringSession).save();
  if (s) localStorage.setItem(SESSION_KEY, s);
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;
let watchdogInstalled = false;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectAttempt += 1;
  const delay = Math.min(30_000, 1_000 * Math.pow(2, Math.min(reconnectAttempt, 5)));
  setConnectionState("reconnecting");
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try {
      const c = await clientPromise!;
      if (!c.connected) {
        await c.connect();
      }
      setConnectionState("connected");
      reconnectAttempt = 0;
    } catch (e) {
      console.warn("[telegram] reconnect failed, retrying:", e);
      scheduleReconnect();
    }
  }, delay);
}

function installWatchdog(client: TelegramClient) {
  if (watchdogInstalled) return;
  watchdogInstalled = true;

  // Poll the connected flag; GramJS handles auto-reconnect internally but
  // sometimes bails after connectionRetries — this ensures we always retry.
  watchdogTimer = setInterval(() => {
    if (!client.connected) {
      scheduleReconnect();
    } else if (connectionState !== "connected") {
      setConnectionState("connected");
      reconnectAttempt = 0;
    }
  }, 5_000);

  const kick = () => {
    if (!client.connected) scheduleReconnect();
  };
  window.addEventListener("online", kick);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") kick();
  });
  window.addEventListener("offline", () => setConnectionState("disconnected"));
}

export async function getClient(): Promise<TelegramClient> {
  if (clientPromise) return clientPromise;
  setConnectionState("connecting");
  clientPromise = (async () => {
    const [{ TelegramClient }, { StringSession }] = await Promise.all([
      import("telegram"),
      import("telegram/sessions"),
    ]);
    const { apiId, apiHash } = await fetchConfig();
    const session = new StringSession(getSavedSession());
    const client = new TelegramClient(session, apiId, apiHash, {
      connectionRetries: Infinity,
      retryDelay: 2000,
      autoReconnect: true,
      useWSS: true,
      floodSleepThreshold: 60,
      baseLogger: undefined,
    });
    (client as any).setLogLevel?.("error");
    await client.connect();
    installWatchdog(client);
    setConnectionState("connected");
    reconnectAttempt = 0;
    return client;
  })();
  try {
    return await clientPromise;
  } catch (e) {
    clientPromise = null;
    setConnectionState("error");
    throw e;
  }
}

/**
 * Invoke a request with automatic DC-migration and transient-error retry.
 * GramJS usually handles *_MIGRATE_X internally, but we defensively catch
 * it and force a DC switch + retry so calls never bubble that error up.
 */
export async function safeInvoke<T = any>(request: any, maxRetries = 3): Promise<T> {
  const client = await getClient();
  let lastErr: any;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      if (!client.connected) {
        await client.connect();
        setConnectionState("connected");
      }
      return await client.invoke(request);
    } catch (e: any) {
      lastErr = e;
      const msg: string = e?.errorMessage || e?.message || "";

      // DC migration errors: PHONE_MIGRATE_X, USER_MIGRATE_X, NETWORK_MIGRATE_X, FILE_MIGRATE_X
      const migrate = /^(PHONE|USER|NETWORK|FILE)_MIGRATE_(\d+)$/.exec(msg);
      if (migrate) {
        const dc = parseInt(migrate[2], 10);
        try {
          console.info(`[telegram] switching to DC ${dc} (${migrate[1]}_MIGRATE)`);
          await (client as any)._switchDC(dc);
          continue;
        } catch (switchErr) {
          console.warn("[telegram] DC switch failed:", switchErr);
        }
      }

      // Connection / transport errors → let watchdog reconnect and retry
      if (
        msg.includes("disconnected") ||
        msg.includes("not connected") ||
        msg.includes("TIMEOUT") ||
        e?.code === "ECONNRESET" ||
        e?.className === "RPCError" && e?.code === -503
      ) {
        setConnectionState("reconnecting");
        try {
          await client.connect();
          setConnectionState("connected");
        } catch {
          scheduleReconnect();
        }
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        continue;
      }

      // FLOOD_WAIT_X — respect Telegram's requested delay (bounded)
      const flood = /^FLOOD_WAIT_(\d+)$/.exec(msg);
      if (flood) {
        const seconds = Math.min(parseInt(flood[1], 10), 30);
        await new Promise((r) => setTimeout(r, seconds * 1000));
        continue;
      }

      throw e;
    }
  }
  throw lastErr;
}

export async function resetClient() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
  watchdogInstalled = false;
  reconnectAttempt = 0;
  if (clientPromise) {
    try {
      const c = await clientPromise;
      await c.disconnect();
      await c.destroy();
    } catch {
      /* ignore */
    }
  }
  clientPromise = null;
  setConnectionState("disconnected");
}
