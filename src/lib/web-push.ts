import { apiCredentials, apiUrl, isNativeApp } from "@/lib/api";

type PushApiResponse = { enabled?: boolean; publicKey?: string; error?: string };

function isPushSupported() {
  return typeof window !== "undefined" && !isNativeApp() && window.isSecureContext &&
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function requestPushApi(body: Record<string, unknown>): Promise<PushApiResponse> {
  const response = await fetch(apiUrl("/api/telegram-push"), {
    method: "POST",
    credentials: apiCredentials(),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({})) as PushApiResponse;
  if (!response.ok) throw new Error(result.error || "Web Push is temporarily unavailable.");
  return result;
}

function decodeApplicationServerKey(value: string) {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export async function getWebPushEnabled() {
  if (!isPushSupported()) return false;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return false;
  const result = await requestPushApi({ action: "status", endpoint: subscription.endpoint });
  return result.enabled === true;
}

export async function enableWebPush() {
  if (!isPushSupported()) throw new Error("Web Push requires a supported browser and a secure connection.");
  const permission = Notification.permission === "granted"
    ? "granted"
    : await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Allow notifications in your browser to enable Web Push.");

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const { publicKey } = await requestPushApi({ action: "key" });
    if (!publicKey) throw new Error("Web Push is not configured yet.");
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeApplicationServerKey(publicKey),
    });
  }

  try {
    await requestPushApi({ action: "register", subscription: subscription.toJSON() });
  } catch (error) {
    await subscription.unsubscribe().catch(() => false);
    throw error;
  }
}

export async function disableWebPush() {
  if (!isPushSupported()) return;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  try {
    await requestPushApi({ action: "unregister", endpoint: subscription.endpoint });
  } finally {
    await subscription.unsubscribe();
  }
}
