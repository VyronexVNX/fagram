import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";
import { supabase } from "@/integrations/supabase/client";

const SESSION_KEY = "fagram_tg_session";

let clientPromise: Promise<TelegramClient> | null = null;
let cachedConfig: { apiId: number; apiHash: string } | null = null;

async function fetchConfig(): Promise<{ apiId: number; apiHash: string }> {
  if (cachedConfig) return cachedConfig;
  const { data, error } = await supabase.functions.invoke("telegram-api", {
    body: { action: "getConfig" },
  });
  if (error || !data?.success) {
    throw new Error(data?.error || error?.message || "Failed to load Telegram config");
  }
  cachedConfig = { apiId: data.apiId, apiHash: data.apiHash };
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

export async function getClient(): Promise<TelegramClient> {
  if (clientPromise) return clientPromise;
  clientPromise = (async () => {
    const { apiId, apiHash } = await fetchConfig();
    const session = new StringSession(getSavedSession());
    const client = new TelegramClient(session, apiId, apiHash, {
      connectionRetries: 5,
      useWSS: true,
      // Silence noisy internal logs
      baseLogger: undefined,
    });
    (client as any).setLogLevel?.("error");
    await client.connect();
    return client;
  })();
  try {
    return await clientPromise;
  } catch (e) {
    clientPromise = null;
    throw e;
  }
}

export async function resetClient() {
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
}
