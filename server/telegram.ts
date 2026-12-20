import type { IncomingMessage, ServerResponse } from "node:http";
import bigInt from "big-integer";
import { Api, TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
export { isSameOrigin } from "./api-origin.js";

export type PeerRef = {
  type: "user" | "group" | "channel";
  id: string;
  accessHash?: string;
  self?: boolean;
};

export type PendingTelegramLogin = {
  phone: string;
  phoneCodeHash: string;
  session: string;
};

export const SESSION_COOKIE = "fagram_tg_session";
export const PENDING_LOGIN_COOKIE = "fagram_tg_pending";
export const ACCOUNT_VAULT_COOKIE = "fagram_tg_accounts";

const COOKIE_PATH = "/api";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
const PENDING_MAX_AGE = 60 * 10;

export function getTelegramCredentials() {
  const apiId = Number(process.env.TELEGRAM_API_ID);
  const apiHash = process.env.TELEGRAM_API_HASH?.trim();
  if (!Number.isSafeInteger(apiId) || apiId <= 0 || !apiHash) {
    throw new Error("Telegram server credentials are not configured.");
  }
  return { apiId, apiHash };
}

export async function createTelegramClient(session = "") {
  const { apiId, apiHash } = getTelegramCredentials();
  const client = new TelegramClient(new StringSession(session), apiId, apiHash, {
    connectionRetries: 3,
    retryDelay: 1000,
    autoReconnect: true,
    floodSleepThreshold: 60,
  });

  try {
    await client.connect();
    return client;
  } catch (error) {
    await disconnectTelegramClient(client);
    throw error;
  }
}

type LooseRecord = Record<string, unknown>;

function asRecord(value: unknown): LooseRecord {
  return value !== null && typeof value === "object" ? value as LooseRecord : {};
}

function recordList(value: unknown): LooseRecord[] {
  return Array.isArray(value) ? value.map(asRecord) : [];
}

export async function disconnectTelegramClient(client: { disconnect: () => Promise<unknown> } | null | undefined) {
  if (!client) return;
  try {
    await client.disconnect();
  } catch {
    // The connection may already have closed.
  }
}

function asJsonObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) || Buffer.isBuffer(value)) {
    throw new Error("A JSON object is required.");
  }
  return value as Record<string, unknown>;
}

export async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const request = req as IncomingMessage & { body?: unknown };
  if (typeof request.body === "string") {
    return asJsonObject(JSON.parse(request.body));
  }
  if (Buffer.isBuffer(request.body)) {
    return asJsonObject(JSON.parse(request.body.toString("utf8")));
  }
  if (request.body !== undefined) {
    return asJsonObject(request.body);
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 1024 * 1024) throw new Error("Request body is too large.");
    chunks.push(buffer);
  }

  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  return asJsonObject(JSON.parse(text));
}

export function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(body, jsonReplacer));
}

export function jsonReplacer(_key: string, value: unknown) {
  return typeof value === "bigint" ? value.toString() : value;
}

function readCookie(req: IncomingMessage, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim() || null;
    }
  }
  return null;
}

function decodeCookie(value: string | null) {
  if (!value || value.length > 4096) return null;
  try {
    return Buffer.from(value, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

function encodeCookie(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function cookieSecurity(req: IncomingMessage) {
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  let originIsSecure = false;
  try {
    originIsSecure = new URL(String(req.headers.origin || "")).protocol === "https:";
  } catch {
    originIsSecure = false;
  }
  const secure = process.env.NODE_ENV === "production" || forwardedProto === "https" || originIsSecure;
  return { secure, sameSite: secure ? "None" : "Lax" };
}

function setCookie(req: IncomingMessage, res: ServerResponse, name: string, value: string, maxAge: number) {
  const { secure, sameSite } = cookieSecurity(req);
  const cookie = `${name}=${encodeCookie(value)}; Path=${COOKIE_PATH}; Max-Age=${maxAge}; HttpOnly; SameSite=${sameSite}${secure ? "; Secure" : ""}`;
  const existing = res.getHeader("Set-Cookie");
  const cookies = Array.isArray(existing) ? existing.map(String) : existing ? [String(existing)] : [];
  res.setHeader("Set-Cookie", [...cookies, cookie]);
}

function clearCookie(req: IncomingMessage, res: ServerResponse, name: string) {
  const { secure, sameSite } = cookieSecurity(req);
  const cookie = `${name}=; Path=${COOKIE_PATH}; Max-Age=0; HttpOnly; SameSite=${sameSite}${secure ? "; Secure" : ""}`;
  const existing = res.getHeader("Set-Cookie");
  const cookies = Array.isArray(existing) ? existing.map(String) : existing ? [String(existing)] : [];
  res.setHeader("Set-Cookie", [...cookies, cookie]);
}

export function readAccountVaultSecret(req: IncomingMessage): string | null {
  return decodeCookie(readCookie(req, ACCOUNT_VAULT_COOKIE));
}

export function setAccountVaultSecret(req: IncomingMessage, res: ServerResponse, secret: string) {
  setCookie(req, res, ACCOUNT_VAULT_COOKIE, secret, SESSION_MAX_AGE);
}

export function clearAccountVaultCookie(req: IncomingMessage, res: ServerResponse) {
  clearCookie(req, res, ACCOUNT_VAULT_COOKIE);
}

export function readTelegramSession(req: IncomingMessage): string | null {
  const value = decodeCookie(readCookie(req, SESSION_COOKIE));
  if (!value || value.length > 2048) return null;
  return value;
}

export function setTelegramSession(req: IncomingMessage, res: ServerResponse, session: string) {
  setCookie(req, res, SESSION_COOKIE, session, SESSION_MAX_AGE);
}

export function readPendingLogin(req: IncomingMessage): PendingTelegramLogin | null {
  const value = decodeCookie(readCookie(req, PENDING_LOGIN_COOKIE));
  if (!value) return null;
  try {
    const pending = JSON.parse(value) as PendingTelegramLogin;
    if (
      typeof pending.phone !== "string" ||
      typeof pending.phoneCodeHash !== "string" ||
      typeof pending.session !== "string" ||
      pending.phone.length > 20 ||
      pending.phoneCodeHash.length > 256 ||
      pending.session.length > 2048
    ) {
      return null;
    }
    return pending;
  } catch {
    return null;
  }
}

export function setPendingLogin(req: IncomingMessage, res: ServerResponse, pending: PendingTelegramLogin) {
  setCookie(req, res, PENDING_LOGIN_COOKIE, JSON.stringify(pending), PENDING_MAX_AGE);
}

export function clearPendingLoginCookie(req: IncomingMessage, res: ServerResponse) {
  clearCookie(req, res, PENDING_LOGIN_COOKIE);
}

export function clearTelegramCookies(req: IncomingMessage, res: ServerResponse) {
  clearCookie(req, res, SESSION_COOKIE);
  clearPendingLoginCookie(req, res);
}

function stringValue(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  return typeof value === "string" ? value : String(value);
}

export function peerRefFromEntity(entity: unknown): PeerRef | null {
  if (!entity || typeof entity !== "object") return null;
  const item = entity as LooseRecord;
  const type = item.type;
  if ((type === "user" || type === "group" || type === "channel") && item.id != null) {
    return {
      type,
      id: stringValue(item.id) || "",
      accessHash: stringValue(item.accessHash),
      self: !!item.self,
    };
  }

  const className = String(item.className || "");
  if (className.includes("User") || item.userId != null) {
    const id = item.id ?? item.userId;
    return id == null
      ? null
      : {
          type: "user",
          id: stringValue(id) || "",
          accessHash: stringValue(item.accessHash),
          self: !!item.self,
        };
  }
  if (className.includes("Channel") || item.channelId != null) {
    const id = item.id ?? item.channelId;
    return id == null
      ? null
      : {
          type: "channel",
          id: stringValue(id) || "",
          accessHash: stringValue(item.accessHash),
        };
  }
  if (className.includes("Chat") || item.chatId != null) {
    const id = item.id ?? item.chatId;
    return id == null ? null : { type: "group", id: stringValue(id) || "" };
  }
  return null;
}

export function toInputPeer(peer: unknown) {
  const ref = peerRefFromEntity(peer);
  if (!ref) throw new Error("A valid Telegram chat is required.");
  if (ref.self) return new Api.InputPeerSelf();
  if (ref.type === "group") {
    return new Api.InputPeerChat({ chatId: bigInt(ref.id) });
  }
  if (!ref.accessHash) throw new Error("This Telegram chat is missing its access hash. Refresh your chats and try again.");
  if (ref.type === "user") {
    return new Api.InputPeerUser({ userId: bigInt(ref.id), accessHash: bigInt(ref.accessHash) });
  }
  return new Api.InputPeerChannel({ channelId: bigInt(ref.id), accessHash: bigInt(ref.accessHash) });
}

export function serializeUser(user: unknown) {
  if (!user || typeof user !== "object") return null;
  const value = user as LooseRecord;
  return {
    id: stringValue(value.id) || "",
    firstName: value.firstName || "",
    lastName: value.lastName || "",
    username: value.username || "",
  };
}

type MediaDetails = {
  kind: string | null;
  mime?: string;
  fileName?: string;
  size?: number;
  duration?: number;
};

function mediaDetails(message: unknown): MediaDetails {
  const item = asRecord(message);
  const rawMedia = item.media;
  if (!rawMedia || typeof rawMedia !== "object") return { kind: null };
  const media = rawMedia as LooseRecord;
  if (String(media.className || "").includes("Photo")) {
    return { kind: "photo", mime: "image/jpeg" };
  }
  const rawDocument = media.document;
  if (!rawDocument || typeof rawDocument !== "object") return { kind: null };
  const document = rawDocument as LooseRecord;
  const attrs = recordList(document.attributes);
  const has = (className: string) => attrs.some((attribute) => attribute.className === className);
  const audio = attrs.find((attribute) => attribute.className === "DocumentAttributeAudio");
  const video = attrs.find((attribute) => attribute.className === "DocumentAttributeVideo");
  const rawFilename = attrs.find((attribute) => attribute.className === "DocumentAttributeFilename")?.fileName;
  const filename = typeof rawFilename === "string" ? rawFilename : undefined;
  const mime = String(document.mimeType || "");
  const size = Number(document.size || 0);

  if (has("DocumentAttributeAnimated")) return { kind: "gif", mime, fileName: filename, size };
  if (has("DocumentAttributeSticker")) return { kind: "sticker", mime, fileName: filename, size };
  if (audio?.voice) return { kind: "voice", mime, fileName: filename, size, duration: Number(audio.duration || 0) };
  if (audio) return { kind: "document", mime, fileName: typeof audio.title === "string" ? audio.title : filename, size, duration: Number(audio.duration || 0) };
  if (video || mime.startsWith("video/")) {
    return { kind: "video", mime, fileName: filename, size, duration: Number(video?.duration || 0) };
  }
  if (mime.startsWith("image/")) return { kind: "photo", mime, fileName: filename, size };
  return { kind: "document", mime, fileName: filename, size };
}

function senderName(message: unknown) {
  const sender = asRecord(asRecord(message).sender);
  if (!sender || Object.keys(sender).length === 0) return undefined;
  if (sender.firstName || sender.lastName) {
    return `${sender.firstName || ""} ${sender.lastName || ""}`.trim();
  }
  return typeof sender.title === "string" ? sender.title : typeof sender.username === "string" ? sender.username : undefined;
}

function serializeReactions(value: unknown) {
  const results = asRecord(value).results;
  if (!Array.isArray(results)) return undefined;
  return results.map((entry) => {
    const reactionCount = asRecord(entry);
    const reaction = asRecord(reactionCount.reaction);
    return {
      emoji: reaction.className === "ReactionEmoji"
        ? reaction.emoticon
        : `custom:${stringValue(reaction.documentId) || ""}`,
      count: Number(reactionCount.count || 0),
      chosen: reactionCount.chosenOrder != null,
    };
  });
}

export function serializeMessage(message: unknown) {
  const item = asRecord(message);
  const media = mediaDetails(message);
  const peer = peerRefFromEntity(item.peerId);
  return {
    id: stringValue(item.id) || "",
    content: String(item.message || ""),
    senderId: stringValue(item.senderId ?? asRecord(item.fromId).userId) || "them",
    senderName: senderName(message),
    peerId: peer?.id || "",
    peer,
    timestamp: Number(item.date || 0) * 1000,
    isRead: !item.unread,
    out: !!item.out,
    mediaKind: media.kind,
    mediaMime: media.mime,
    mediaFileName: media.fileName,
    mediaSize: media.size,
    mediaDuration: media.duration,
    edited: item.editDate != null,
    replyToId: stringValue(asRecord(item.replyTo).replyToMsgId),
    reactions: serializeReactions(item.reactions),
  };
}

function messagePreview(message: unknown) {
  const item = asRecord(message);
  if (!message) return "";
  if (item.message) return String(item.message);
  const kind = mediaDetails(message).kind;
  if (kind === "photo") return "Photo";
  if (kind === "video") return "Video";
  if (kind === "voice") return "Voice message";
  if (kind === "sticker") return "Sticker";
  if (kind) return "Attachment";
  if (item.action) return "Service message";
  return "";
}

export function serializeDialog(dialog: unknown) {
  const item = asRecord(dialog);
  const entity = asRecord(item.entity);
  const className = String(entity.className || "");
  const peer = peerRefFromEntity(item.entity);
  if (!peer) return null;
  const name =
    item.title ||
    (entity.firstName
      ? `${entity.firstName} ${entity.lastName || ""}`.trim()
      : entity.username || "Unknown");
  const isUser = className === "User";
  const isChannel = className === "Channel" && !!entity.broadcast;
  const isGroup = className === "Chat" || (className === "Channel" && !entity.broadcast);
  const message = asRecord(item.message);
  const muteUntil = asRecord(asRecord(item.dialog).notifySettings).muteUntil;
  const photoId = asRecord(entity.photo).photoId;
  return {
    id: `${peer.type}:${peer.id}`,
    peer,
    name,
    photoId: photoId != null ? String(photoId) : undefined,
    lastMessage: messagePreview(item.message),
    lastMessageDate: message.date ? Number(message.date) * 1000 : null,
    unreadCount: Number(item.unreadCount || 0),
    isOnline: isUser && asRecord(entity.status).className === "UserStatusOnline",
    isUser,
    isGroup,
    isChannel,
    isPinned: !!item.pinned,
    isMuted: muteUntil != null && Number(muteUntil) !== 0,
  };
}

export function serializeUpdate(update: unknown) {
  const item = asRecord(update);
  const action = asRecord(item.action);
  return {
    className: item.className,
    userId: stringValue(item.userId),
    chatId: stringValue(item.chatId),
    channelId: stringValue(item.channelId),
    peer: peerRefFromEntity(item.peer),
    action: item.action ? { className: action.className } : undefined,
    maxId: Number(item.maxId || 0),
    messageId: stringValue(item.messageId ?? item.msgId),
    reactions: serializeReactions(item.reactions),
  };
}

export function publicTelegramError(error: unknown) {
  const details = error && typeof error === "object"
    ? error as { errorMessage?: unknown; message?: unknown }
    : {};
  const message = String(details.errorMessage || details.message || "");
  if (message.includes("Telegram server credentials are not configured.")) {
    return "Telegram sign-in is not configured. The app owner must set TELEGRAM_API_ID and TELEGRAM_API_HASH on the server.";
  }
  if (message.includes("API_ID_INVALID")) return "Telegram sign-in is misconfigured. Contact support.";
  if (message.includes("API_ID_PUBLISHED_FLOOD")) return "Telegram has temporarily restricted this app's sign-in credentials. Try again later.";
  if (message.includes("PHONE_NUMBER_FLOOD")) return "Telegram has temporarily limited code requests for this phone number. Wait before trying again.";
  if (message.includes("PHONE_NUMBER_INVALID")) return "Enter a valid Telegram phone number with its country code.";
  if (message.includes("PHONE_NUMBER_UNOCCUPIED")) {
    return "This phone number is not registered with Telegram. Create an account in Telegram first, then sign in here.";
  }
  if (message.includes("PHONE_NUMBER_BANNED")) return "Telegram has restricted this phone number.";
  if (message.includes("PHONE_CODE_EMPTY") || message.includes("PHONE_CODE_INVALID")) {
    return "That Telegram login code is incorrect.";
  }
  if (message.includes("PHONE_CODE_EXPIRED")) return "That Telegram login code expired. Request a new one.";
  if (message.includes("PASSWORD_HASH_INVALID")) return "That Telegram password is incorrect.";
  if (message.includes("SESSION_PASSWORD_NEEDED")) return "Enter your Telegram two-step verification password.";
  if (message.includes("PHONE_CODE_FLOOD")) return "Too many login code attempts. Wait before trying again.";
  const flood = /FLOOD_WAIT_(\d+)/.exec(message);
  if (flood) return `Telegram asked you to wait ${flood[1]} seconds before trying again.`;
  return "Telegram could not complete that request. Please try again.";
}

export function telegramErrorCode(error: unknown) {
  const details = error && typeof error === "object"
    ? error as { errorMessage?: unknown; message?: unknown }
    : {};
  return String(details.errorMessage || details.message || "");
}
