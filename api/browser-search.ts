import type { IncomingMessage, ServerResponse } from "node:http";
import { checkBrowserSearchRateLimit } from "../server/telegram-rate-limit.js";

type SearchProvider = "brave" | "google";
type SearchResult = { title: string; url: string; snippet: string };
type ApiRequest = IncomingMessage & { method?: string };

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, limit: number) {
  if (typeof value !== "string") return "";
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, limit);
}

function safeResultUrl(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function normalizeResults(value: unknown, provider: SearchProvider): SearchResult[] {
  if (!isRecord(value)) return [];
  const entries = provider === "brave"
    ? (isRecord(value.web) && Array.isArray(value.web.results) ? value.web.results : [])
    : (Array.isArray(value.items) ? value.items : []);

  return entries.slice(0, 10).flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const title = cleanText(entry.title, 300);
    const url = safeResultUrl(provider === "brave" ? entry.url : entry.link);
    const snippet = cleanText(provider === "brave" ? entry.description : entry.snippet, 1200);
    return title && url ? [{ title, url, snippet }] : [];
  });
}

function sendJson(res: ServerResponse, status: number, body: JsonRecord) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
}

function isSameOrigin(req: ApiRequest) {
  const origin = req.headers.origin;
  if (typeof origin !== "string") return true;

  const forwardedHost = req.headers["x-forwarded-host"];
  const hostHeader = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost;
  const host = hostHeader?.split(",")[0]?.trim() || req.headers.host;
  if (!host) return false;

  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

function methodNotAllowed(res: ServerResponse) {
  res.setHeader("Allow", "GET");
  sendJson(res, 405, { error: "Method not allowed." });
}

export default async function handler(req: ApiRequest, res: ServerResponse) {
  if (req.method !== "GET") return methodNotAllowed(res);
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: "Request origin was rejected." });

  let url: URL;
  try {
    url = new URL(req.url || "/", "https://fagram.local");
  } catch {
    return sendJson(res, 400, { error: "The search request is invalid." });
  }

  const query = url.searchParams.get("q")?.trim() || "";
  const providerValue = url.searchParams.get("provider") || "brave";
  if (!query || query.length > 256) {
    return sendJson(res, 400, { error: "Enter a search between 1 and 256 characters." });
  }
  if (providerValue !== "brave" && providerValue !== "google") {
    return sendJson(res, 400, { error: "Choose a supported search provider." });
  }
  const provider: SearchProvider = providerValue;
  const braveKey = process.env.BRAVE_SEARCH_API_KEY?.trim();
  const googleKey = process.env.GOOGLE_CUSTOM_SEARCH_API_KEY?.trim();
  const googleEngineId = process.env.GOOGLE_CUSTOM_SEARCH_ENGINE_ID?.trim();

  if (provider === "brave" && !braveKey) {
    return sendJson(res, 503, { error: "Brave Search is not configured yet." });
  }
  if (provider === "google" && (!googleKey || !googleEngineId)) {
    return sendJson(res, 503, { error: "Google Custom Search needs an API key and search-engine ID." });
  }

  try {
    const retryAfter = await checkBrowserSearchRateLimit(req);
    if (retryAfter !== null) {
      res.setHeader("Retry-After", String(retryAfter));
      return sendJson(res, 429, { error: "Too many searches. Wait a little and try again." });
    }
  } catch {
    return sendJson(res, 503, { error: "Search is temporarily unavailable." });
  }

  const endpoint = provider === "brave"
    ? new URL("https://api.search.brave.com/res/v1/web/search")
    : new URL("https://www.googleapis.com/customsearch/v1");
  endpoint.searchParams.set("q", query);
  if (provider === "brave") {
    endpoint.searchParams.set("count", "10");
    endpoint.searchParams.set("safesearch", "moderate");
  } else {
    endpoint.searchParams.set("key", googleKey!);
    endpoint.searchParams.set("cx", googleEngineId!);
    endpoint.searchParams.set("num", "10");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(endpoint, {
      headers: provider === "brave"
        ? { Accept: "application/json", "X-Subscription-Token": braveKey! }
        : { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) return sendJson(res, 502, { error: "The search provider could not complete this request." });

    const data: unknown = await response.json();
    return sendJson(res, 200, {
      provider,
      results: normalizeResults(data, provider),
    });
  } catch {
    return sendJson(res, 502, { error: "The search provider could not complete this request." });
  } finally {
    clearTimeout(timeout);
  }
}
