import { createHmac } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export type TelegramAuthRateLimitAction = "sendCode" | "signInWithCode" | "checkPassword";
type LimitDimension = "ip" | "phone";
type RealtimeDimension = "ip" | "session";
type LimitRule = Record<LimitDimension, number>;

const WINDOW = "15 m";
const REALTIME_WINDOW = "1 m";
const REALTIME_RULES: Record<RealtimeDimension, number> = { ip: 240, session: 120 };
const RULES: Record<TelegramAuthRateLimitAction, LimitRule> = {
  sendCode: { ip: 5, phone: 3 },
  signInWithCode: { ip: 15, phone: 10 },
  checkPassword: { ip: 10, phone: 8 },
};

const limiters = new Map<string, Ratelimit>();
const realtimeLimiters = new Map<RealtimeDimension, Ratelimit>();
let browserSearchLimiter: Ratelimit | null = null;
let aiAssistantLimiter: Ratelimit | null = null;
let aiAssistantIpLimiter: Ratelimit | null = null;
let redisClient: Redis | null = null;

function getRedisClient() {
  const url = process.env.KV_REST_API_URL?.trim();
  const token = process.env.KV_REST_API_TOKEN?.trim();
  if (!url || !token) throw new Error("Upstash Redis is not configured.");
  if (!redisClient) redisClient = new Redis({ url, token });
  return { client: redisClient, token };
}

function getClientIp(req: IncomingMessage) {
  const forwardedHeader = req.headers["x-vercel-forwarded-for"];
  const forwarded = Array.isArray(forwardedHeader) ? forwardedHeader[0] : forwardedHeader;
  const forwardedIp = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "";
  return forwardedIp.slice(0, 64) || req.socket.remoteAddress || "unknown";
}

function hashIdentifier(token: string, scope: string, value: string) {
  return createHmac("sha256", token).update(`${scope}:${value}`).digest("hex");
}

function getLimiter(
  client: Redis,
  action: TelegramAuthRateLimitAction,
  dimension: LimitDimension,
  maxRequests: number
) {
  const key = `${action}:${dimension}`;
  const existing = limiters.get(key);
  if (existing) return existing;

  const limiter = new Ratelimit({
    redis: client,
    limiter: Ratelimit.slidingWindow(maxRequests, WINDOW),
    prefix: `fagram:telegram:auth:${action}:${dimension}`,
    analytics: false,
    ephemeralCache: false,
    timeout: 0,
    enableTelemetry: false,
  });
  limiters.set(key, limiter);
  return limiter;
}

function getRealtimeLimiter(client: Redis, dimension: RealtimeDimension) {
  const existing = realtimeLimiters.get(dimension);
  if (existing) return existing;

  const limiter = new Ratelimit({
    redis: client,
    limiter: Ratelimit.slidingWindow(REALTIME_RULES[dimension], REALTIME_WINDOW),
    prefix: `fagram:telegram:realtime:${dimension}`,
    analytics: false,
    ephemeralCache: false,
    timeout: 0,
    enableTelemetry: false,
  });
  realtimeLimiters.set(dimension, limiter);
  return limiter;
}

function getBrowserSearchLimiter(client: Redis) {
  if (browserSearchLimiter) return browserSearchLimiter;

  browserSearchLimiter = new Ratelimit({
    redis: client,
    limiter: Ratelimit.slidingWindow(30, WINDOW),
    prefix: "fagram:browser:search:ip",
    analytics: false,
    ephemeralCache: false,
    timeout: 0,
    enableTelemetry: false,
  });
  return browserSearchLimiter;
}

export async function checkTelegramAuthRateLimit(
  req: IncomingMessage,
  action: TelegramAuthRateLimitAction,
  phone: string
): Promise<number | null> {
  const limits = RULES[action];
  const ip = getClientIp(req);
  if (!process.env.KV_REST_API_URL?.trim() || !process.env.KV_REST_API_TOKEN?.trim()) {
    if (process.env.NODE_ENV === "production") throw new Error("Upstash Redis is required for production rate limiting.");
    return memoryLimit(WINDOW_MS, [`${action}:ip:${ip}`, limits.ip], [`${action}:phone:${phone}`, limits.phone]);
  }
  const { client, token } = getRedisClient();
  const [ipResult, phoneResult] = await Promise.all([
    getLimiter(client, action, "ip", limits.ip).limit(hashIdentifier(token, `${action}:ip`, ip)),
    getLimiter(client, action, "phone", limits.phone).limit(hashIdentifier(token, `${action}:phone`, phone)),
  ]);
  const blockedResults = [ipResult, phoneResult].filter((result) => !result.success);
  if (blockedResults.length === 0) return null;

  const retryAt = Math.max(...blockedResults.map((result) => result.reset));
  return Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
}

export async function checkTelegramRealtimeRateLimit(
  req: IncomingMessage,
  session: string
): Promise<number | null> {
  if (!session || session.length > 2048) throw new Error("A valid Telegram session is required.");
  const ip = getClientIp(req);
  const url = process.env.KV_REST_API_URL?.trim();
  const token = process.env.KV_REST_API_TOKEN?.trim();

  if (!url || !token) {
    if (process.env.NODE_ENV === "production") throw new Error("Upstash Redis is required for production rate limiting.");
    const sessionKey = hashIdentifier("fagram-dev-only-ratelimit", "realtime:session", session);
    return memoryLimit(
      60_000,
      [`realtime:ip:${ip}`, REALTIME_RULES.ip],
      [`realtime:session:${sessionKey}`, REALTIME_RULES.session]
    );
  }

  const { client } = getRedisClient();
  const [ipResult, sessionResult] = await Promise.all([
    getRealtimeLimiter(client, "ip").limit(hashIdentifier(token, "realtime:ip", ip)),
    getRealtimeLimiter(client, "session").limit(hashIdentifier(token, "realtime:session", session)),
  ]);
  const blockedResults = [ipResult, sessionResult].filter((result) => !result.success);
  if (blockedResults.length === 0) return null;

  const retryAt = Math.max(...blockedResults.map((result) => result.reset));
  return Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
}

export async function checkBrowserSearchRateLimit(req: IncomingMessage): Promise<number | null> {
  const ip = getClientIp(req);
  const url = process.env.KV_REST_API_URL?.trim();
  const token = process.env.KV_REST_API_TOKEN?.trim();

  if (!url || !token) {
    if (process.env.NODE_ENV === "production") throw new Error("Upstash Redis is required for production rate limiting.");
    const key = hashIdentifier("fagram-dev-only-ratelimit", "browser-search:ip", ip);
    return memoryLimit(WINDOW_MS, [`browser-search:ip:${key}`, 30]);
  }

  const { client } = getRedisClient();
  const result = await getBrowserSearchLimiter(client).limit(hashIdentifier(token, "browser-search:ip", ip));
  if (result.success) return null;
  return Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
}

export async function checkAiAssistantRateLimit(req: IncomingMessage, session: string): Promise<number | null> {
  const ip = getClientIp(req);
  const url = process.env.KV_REST_API_URL?.trim();
  const token = process.env.KV_REST_API_TOKEN?.trim();

  if (!url || !token) {
    if (process.env.NODE_ENV === "production") throw new Error("Upstash Redis is required for production rate limiting.");
    const sessionKey = hashIdentifier("fagram-dev-only-ratelimit", "ai:session", session);
    return memoryLimit(
      WINDOW_MS,
      [`ai:ip:${ip}`, 20],
      [`ai:session:${sessionKey}`, 12]
    );
  }

  const { client } = getRedisClient();
  if (!aiAssistantLimiter) {
    aiAssistantLimiter = new Ratelimit({
      redis: client,
      limiter: Ratelimit.slidingWindow(12, WINDOW),
      prefix: "fagram:ai-assistant:session",
      analytics: false,
      ephemeralCache: false,
      timeout: 0,
      enableTelemetry: false,
    });
  }
  if (!aiAssistantIpLimiter) {
    aiAssistantIpLimiter = new Ratelimit({
      redis: client,
      limiter: Ratelimit.slidingWindow(20, WINDOW),
      prefix: "fagram:ai-assistant:ip",
      analytics: false,
      ephemeralCache: false,
      timeout: 0,
      enableTelemetry: false,
    });
  }
  const [ipResult, sessionResult] = await Promise.all([
    aiAssistantIpLimiter.limit(hashIdentifier(token, "ai:ip", ip)),
    aiAssistantLimiter.limit(hashIdentifier(token, "ai:session", session)),
  ]);
  const blocked = [ipResult, sessionResult].filter((result) => !result.success);
  if (blocked.length === 0) return null;
  const retryAt = Math.max(...blocked.map((result) => result.reset));
  return Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
}

// In-memory fallback for environments without Redis (e.g. the preview dev server).
const WINDOW_MS = 15 * 60 * 1000;
const memoryHits = new Map<string, number[]>();

function memoryLimit(windowMs: number, ...checks: [string, number][]): number | null {
  const now = Date.now();
  let retryAfter: number | null = null;
  for (const [key, max] of checks) {
    const hits = (memoryHits.get(key) || []).filter((time) => now - time < windowMs);
    if (hits.length >= max) {
      const wait = Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
      retryAfter = Math.max(retryAfter ?? 0, wait);
    }
    memoryHits.set(key, hits);
  }
  if (retryAfter !== null) return retryAfter;
  for (const [key] of checks) memoryHits.get(key)!.push(now);
  return null;
}
