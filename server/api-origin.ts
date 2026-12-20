import type { IncomingMessage, ServerResponse } from "node:http";

const NATIVE_APP_ORIGINS = new Set(["https://fagram", "capacitor://fagram"]);
const DEFAULT_ALLOWED_METHODS = "GET, POST, OPTIONS";
const DEFAULT_ALLOWED_HEADERS = "Accept, Content-Type";

function configuredNativeOrigins() {
  return new Set(
    (process.env.FAGRAM_NATIVE_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
}

function requestHosts(req: IncomingMessage) {
  const forwardedHost = req.headers["x-forwarded-host"];
  const forwardedHosts = (Array.isArray(forwardedHost) ? forwardedHost : [forwardedHost])
    .filter((value): value is string => typeof value === "string")
    .flatMap((value) => value.split(","))
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const requestHost = req.headers.host?.trim().toLowerCase();
  return process.env.NODE_ENV === "production"
    ? requestHost ? [requestHost] : []
    : [...(requestHost ? [requestHost] : []), ...forwardedHosts];
}

export function getTrustedOrigin(req: IncomingMessage): string | null {
  const rawOrigin = req.headers.origin;
  if (typeof rawOrigin !== "string") return null;
  const origin = rawOrigin.trim();
  if (!origin || origin === "null") return null;

  if (NATIVE_APP_ORIGINS.has(origin) || configuredNativeOrigins().has(origin)) return origin;

  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") return null;
    return requestHosts(req).includes(parsed.host.toLowerCase()) ? parsed.origin : null;
  } catch {
    return null;
  }
}

export function isSameOrigin(req: IncomingMessage) {
  return getTrustedOrigin(req) !== null;
}

function appendVary(res: ServerResponse, value: string) {
  const existing = typeof res.getHeader === "function" ? res.getHeader("Vary") : undefined;
  const values = (Array.isArray(existing) ? existing.map(String) : existing ? [String(existing)] : [])
    .flatMap((entry) => entry.split(","))
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (!values.some((entry) => entry.toLowerCase() === value.toLowerCase())) values.push(value);
  res.setHeader("Vary", values.join(", "));
}

export function applyCorsHeaders(req: IncomingMessage, res: ServerResponse) {
  const origin = getTrustedOrigin(req);
  if (!origin) return;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  appendVary(res, "Origin");
}

export function handleCorsPreflight(req: IncomingMessage & { method?: string }, res: ServerResponse) {
  if (req.method !== "OPTIONS") return false;
  applyCorsHeaders(req, res);
  if (!getTrustedOrigin(req)) {
    res.statusCode = 403;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "Request origin was rejected." }));
    return true;
  }
  res.statusCode = 204;
  res.setHeader("Allow", DEFAULT_ALLOWED_METHODS);
  res.setHeader("Access-Control-Allow-Methods", DEFAULT_ALLOWED_METHODS);
  res.setHeader("Access-Control-Allow-Headers", DEFAULT_ALLOWED_HEADERS);
  res.setHeader("Access-Control-Max-Age", "600");
  res.end();
  return true;
}
