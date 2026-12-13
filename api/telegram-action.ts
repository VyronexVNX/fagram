import type { IncomingMessage, ServerResponse } from "node:http";
import { runTelegramAction } from "../server/telegram-actions.js";
import { checkTelegramRealtimeRateLimit } from "../server/telegram-rate-limit.js";
import {
  clearTelegramCookies,
  createTelegramClient,
  disconnectTelegramClient,
  isSameOrigin,
  publicTelegramError,
  readJsonBody,
  readTelegramSession,
  sendJson,
} from "../server/telegram.js";

type ApiRequest = IncomingMessage & { method?: string; body?: unknown };

const SUPPORTED_ACTIONS = new Set([
  "getClientConfig", "getMe", "getPeerProfile", "listDialogs", "getPeerPhotos", "getHistory",
  "searchMessages", "searchGlobal", "resolveReplySnippets", "downloadMessageMedia", "sendText",
  "sendCustomEmoji", "editMessageText", "deleteMessages", "forwardMessages", "sendReaction",
  "sendMedia", "sendVoiceNote", "getEmojiGroups", "getEmojiStickers", "getStickerCategory",
  "getCustomEmoji", "getGifResults", "sendGif", "setEmojiStatus", "setProfileEmoji", "getStickers",
  "downloadStickerThumb", "downloadStickerThumbnails", "sendSticker", "pinDialog", "muteDialog",
  "sendTypingAction", "markRead", "listStories", "downloadStoryMedia", "markStoriesRead", "sendStory",
]);

function methodNotAllowed(res: ServerResponse) {
  res.setHeader("Allow", "POST");
  sendJson(res, 405, { error: "Method not allowed." });
}

export default async function handler(req: ApiRequest, res: ServerResponse) {
  if (req.method !== "POST") return methodNotAllowed(res);
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: "Request origin was rejected." });

  const contentType = req.headers["content-type"];
  if (typeof contentType !== "string" || !/^application\/json(?:\s*;|$)/i.test(contentType.trim())) {
    return sendJson(res, 415, { error: "Content-Type must be application/json." });
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req, 4_500_000);
  } catch {
    return sendJson(res, 400, { error: "The request body is invalid or too large." });
  }

  const action = typeof body.action === "string" ? body.action : "";
  const payload = body.payload;
  if (!SUPPORTED_ACTIONS.has(action)) return sendJson(res, 400, { error: "That Telegram action is not supported." });
  if (payload !== undefined && payload !== null && (typeof payload !== "object" || Array.isArray(payload))) {
    return sendJson(res, 400, { error: "The Telegram action payload is invalid." });
  }

  const session = readTelegramSession(req);
  if (!session) return sendJson(res, 401, { error: "Sign in to Telegram first." });

  try {
    const retryAfter = await checkTelegramRealtimeRateLimit(req, session);
    if (retryAfter !== null) {
      res.setHeader("Retry-After", String(retryAfter));
      return sendJson(res, 429, { error: "Too many Telegram actions. Wait before trying again.", retryAfter });
    }
  } catch {
    return sendJson(res, 503, { error: "Telegram is temporarily unavailable. Try again shortly." });
  }

  let client: Awaited<ReturnType<typeof createTelegramClient>> | null = null;
  try {
    client = await createTelegramClient(session);
    if (!(await client.checkAuthorization())) {
      clearTelegramCookies(req, res);
      return sendJson(res, 401, { error: "Your Telegram session has expired. Sign in again." });
    }
    const result = await runTelegramAction(client, action, (payload as Record<string, unknown> | undefined) || {});
    return sendJson(res, 200, { result });
  } catch (error) {
    return sendJson(res, 400, { error: publicTelegramError(error) });
  } finally {
    await disconnectTelegramClient(client);
  }
}
