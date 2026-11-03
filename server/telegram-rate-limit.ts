import { createHmac } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export type TelegramAuthRateLimitAction = "sendCode" | "signInWithCode" | "checkPassword";
type LimitDimension = "ip" | "phone";
type LimitRule = Record<LimitDimension, number>;

const WINDOW = "15 m";
const RULES: Record<TelegramAuthRateLimitAction, LimitRule> = {
  sendCode: { ip: 5, phone: 3 },
  signInWithCode: { ip: 15, phone: 10 },
  checkPassword: { ip: 10, phone: 8 },
};

const limiters = new Map<string, Ratelimit>();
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

export async function checkTelegramAuthRateLimit(
  req: IncomingMessage,
  action: TelegramAuthRateLimitAction,
  phone: string
): Promise<number | null> {
  const { client, token } = getRedisClient();
  const limits = RULES[action];
  const ip = getClientIp(req);
  const [ipResult, phoneResult] = await Promise.all([
    getLimiter(client, action, "ip", limits.ip).limit(hashIdentifier(token, `${action}:ip`, ip)),
    getLimiter(client, action, "phone", limits.phone).limit(hashIdentifier(token, `${action}:phone`, phone)),
  ]);
  const blockedResults = [ipResult, phoneResult].filter((result) => !result.success);
  if (blockedResults.length === 0) return null;

  const retryAt = Math.max(...blockedResults.map((result) => result.reset));
  return Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
}
