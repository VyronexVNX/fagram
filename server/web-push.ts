import { createHmac, createECDH } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";

type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

type StoredSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

let database: SupabaseClient | null = null;

function getDatabase() {
  const url = process.env.FAGRAM_SUPABASE_URL?.trim();
  const serviceKey = process.env.FAGRAM_SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) throw new Error("Push subscription storage is not configured.");
  if (!database) {
    database = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return database;
}

function getVapidConfig() {
  const masterSecret = process.env.secret?.trim();
  if (!masterSecret || Buffer.byteLength(masterSecret) < 32) {
    throw new Error("A stable server secret of at least 32 bytes is required for Web Push.");
  }

  let privateKey: Buffer | null = null;
  let publicKey: Buffer | null = null;
  for (let counter = 0; counter < 8 && !privateKey; counter += 1) {
    const candidate = createHmac("sha256", masterSecret)
      .update(`fagram:web-push:v1:${counter}`)
      .digest();
    const curve = createECDH("prime256v1");
    try {
      curve.setPrivateKey(candidate);
      privateKey = candidate;
      publicKey = curve.getPublicKey(undefined, "uncompressed");
    } catch {
      // A candidate outside the P-256 scalar range is re-derived with a new counter.
    }
  }
  if (!privateKey || !publicKey) throw new Error("Could not initialize Web Push keys.");

  const vercelHost = process.env.VERCEL_URL?.trim().replace(/^https?:\/\//i, "");
  const subject = vercelHost && /^[a-z0-9.-]+(?::\d+)?$/i.test(vercelHost)
    ? `https://${vercelHost}`
    : "https://localhost";
  return {
    publicKey: publicKey.toString("base64url"),
    privateKey: privateKey.toString("base64url"),
    subject,
  };
}

function configureWebPush() {
  const { publicKey, privateKey, subject } = getVapidConfig();
  setVapidDetails(subject, publicKey, privateKey);
  return publicKey;
}

export function getWebPushPublicKey() {
  return configureWebPush();
}

export function isAllowedPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    const hostname = url.hostname.toLowerCase();
    return hostname === "fcm.googleapis.com" ||
      hostname === "updates.push.services.mozilla.com" ||
      hostname.endsWith(".push.services.mozilla.com") ||
      hostname === "web.push.apple.com" ||
      hostname.endsWith(".notify.windows.com");
  } catch {
    return false;
  }
}

export function isValidPushSubscription(value: unknown): value is PushSubscriptionInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const subscription = value as Record<string, unknown>;
  if (!isAllowedPushEndpoint(subscription.endpoint)) return false;
  if (!subscription.keys || typeof subscription.keys !== "object" || Array.isArray(subscription.keys)) return false;
  const keys = subscription.keys as Record<string, unknown>;
  return typeof keys.p256dh === "string" && keys.p256dh.length >= 16 && keys.p256dh.length <= 256 &&
    typeof keys.auth === "string" && keys.auth.length >= 8 && keys.auth.length <= 256;
}

export async function hasPushSubscription(accountId: string, endpoint: string) {
  const { data, error } = await getDatabase()
    .from("web_push_subscriptions")
    .select("endpoint")
    .eq("account_id", accountId)
    .eq("endpoint", endpoint)
    .maybeSingle();
  if (error) throw new Error("Could not check the push subscription.");
  return !!data;
}

export async function savePushSubscription(accountId: string, subscription: PushSubscriptionInput) {
  const { error } = await getDatabase()
    .from("web_push_subscriptions")
    .upsert({
      endpoint: subscription.endpoint,
      account_id: accountId,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
    }, { onConflict: "endpoint" });
  if (error) throw new Error("Could not save the push subscription.");
}

export async function deletePushSubscription(accountId: string, endpoint: string) {
  const { error } = await getDatabase()
    .from("web_push_subscriptions")
    .delete()
    .eq("account_id", accountId)
    .eq("endpoint", endpoint);
  if (error) throw new Error("Could not remove the push subscription.");
}

export async function sendTelegramPush(
  accountId: string,
  message: { title: string; body: string; peerId?: string },
) {
  configureWebPush();
  const { data, error } = await getDatabase()
    .from("web_push_subscriptions")
    .select("endpoint,p256dh,auth")
    .eq("account_id", accountId);
  if (error) throw new Error("Could not load push subscriptions.");

  const payload = JSON.stringify({
    title: message.title.slice(0, 80),
    body: message.body.slice(0, 160),
    peerId: message.peerId?.slice(0, 64) ?? "",
  });

  await Promise.all((data as StoredSubscription[]).map(async (subscription) => {
    try {
      await sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, payload, { TTL: 60 });
    } catch (error) {
      const statusCode = typeof error === "object" && error !== null && "statusCode" in error
        ? Number((error as { statusCode: unknown }).statusCode)
        : 0;
      if (statusCode === 404 || statusCode === 410) {
        await deletePushSubscription(accountId, subscription.endpoint).catch(() => {});
      }
    }
  }));
}
