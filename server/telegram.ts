import type { IncomingMessage, ServerResponse } from "node:http";
import bigInt from "big-integer";
import { Api, TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";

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

export async function disconnectTelegramClient(client: any) {
  if (!client) return;
  try {
    await client.disconnect();
  } catch {
    // The connection may already have closed.
  }
}

export function isSameOrigin(req: IncomingMessage) {
  const origin = req.headers.origin;
  const forwardedHost = req.headers["x-forwarded-host"];
  const forwardedHosts = (Array.isArray(forwardedHost) ? forwardedHost : [forwardedHost])
    .filter((value): value is string => typeof value === "string")
    .flatMap((value) => value.split(","))
    .map((value) => value.trim().toLowerCase());
  const requestHost = req.headers.host?.trim().toLowerCase();
  const hosts = process.env.NODE_ENV === "production"
    ? requestHost ? [requestHost] : []
    : [...(requestHost ? [requestHost] : []), ...forwardedHosts];
  if (typeof origin !== "string" || hosts.length === 0) return false;

  try {
    const parsedOrigin = new URL(origin);
    const protocol = parsedOrigin.protocol;
    if (protocol !== "https:" && protocol !== "http:") return false;
    if (process.env.NODE_ENV === "production" && protocol !== "https:") return false;
    return hosts.includes(parsedOrigin.host.toLowerCase());
  } catch {
    return false;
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

export function peerRefFromEntity(entity: any): PeerRef | null {
  if (!entity || typeof entity !== "object") return null;
  if (["user", "group", "channel"].includes(entity.type) && entity.id != null) {
    return {
      type: entity.type,
      id: stringValue(entity.id) || "",
      accessHash: stringValue(entity.accessHash),
      self: !!entity.self,
    };
  }

  const className = String(entity.className || "");
  if (className.includes("User") || entity.userId != null) {
    const id = entity.id ?? entity.userId;
    return id == null
      ? null
      : {
          type: "user",
          id: stringValue(id) || "",
          accessHash: stringValue(entity.accessHash),
          self: !!entity.self,
        };
  }
  if (className.includes("Channel") || entity.channelId != null) {
    const id = entity.id ?? entity.channelId;
    return id == null
      ? null
      : {
          type: "channel",
          id: stringValue(id) || "",
          accessHash: stringValue(entity.accessHash),
        };
  }
  if (className.includes("Chat") || entity.chatId != null) {
    const id = entity.id ?? entity.chatId;
    return id == null ? null : { type: "group", id: stringValue(id) || "" };
  }
  return null;
}

export function toInputPeer(peer: any) {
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

export function serializeUser(user: any) {
  if (!user) return null;
  return {
    id: stringValue(user.id) || "",
    firstName: user.firstName || "",
    lastName: user.lastName || "",
    username: user.username || "",
  };
}

function mediaDetails(message: any) {
  const media = message?.media;
  if (!media) return { kind: null as string | null };
  if (String(media.className || "").includes("Photo")) {
    return { kind: "photo", mime: "image/jpeg" };
  }
  const document = media.document;
  if (!document) return { kind: null as string | null };
  const attrs = Array.isArray(document.attributes) ? document.attributes : [];
  const has = (className: string) => attrs.some((attribute: any) => attribute.className === className);
  const audio = attrs.find((attribute: any) => attribute.className === "DocumentAttributeAudio");
  const video = attrs.find((attribute: any) => attribute.className === "DocumentAttributeVideo");
  const filename = attrs.find((attribute: any) => attribute.className === "DocumentAttributeFilename")?.fileName;
  const mime = String(document.mimeType || "");
  const size = Number(document.size || 0);

  if (has("DocumentAttributeAnimated")) return { kind: "gif", mime, fileName: filename, size };
  if (has("DocumentAttributeSticker")) return { kind: "sticker", mime, fileName: filename, size };
  if (audio?.voice) return { kind: "voice", mime, fileName: filename, size, duration: Number(audio.duration || 0) };
  if (audio) return { kind: "document", mime, fileName: audio.title || filename, size, duration: Number(audio.duration || 0) };
  if (video || mime.startsWith("video/")) {
    return { kind: "video", mime, fileName: filename, size, duration: Number(video?.duration || 0) };
  }
  if (mime.startsWith("image/")) return { kind: "photo", mime, fileName: filename, size };
  return { kind: "document", mime, fileName: filename, size };
}

function senderName(message: any) {
  const sender = message?.sender;
  if (!sender) return undefined;
  if (sender.firstName || sender.lastName) {
    return `${sender.firstName || ""} ${sender.lastName || ""}`.trim();
  }
  return sender.title || sender.username || undefined;
}

function serializeReactions(value: any) {
  const results = value?.results;
  if (!Array.isArray(results)) return undefined;
  return results.map((reactionCount: any) => {
    const reaction = reactionCount.reaction;
    return {
      emoji: reaction?.className === "ReactionEmoji"
        ? reaction.emoticon
        : `custom:${stringValue(reaction?.documentId) || ""}`,
      count: Number(reactionCount.count || 0),
      chosen: reactionCount.chosenOrder != null,
    };
  });
}

export function serializeMessage(message: any) {
  const media = mediaDetails(message);
  const peer = peerRefFromEntity(message?.peerId);
  return {
    id: stringValue(message?.id) || "",
    content: String(message?.message || ""),
    senderId: stringValue(message?.senderId ?? message?.fromId?.userId) || "them",
    senderName: senderName(message),
    peerId: peer?.id || "",
    peer,
    timestamp: Number(message?.date || 0) * 1000,
    isRead: !message?.unread,
    out: !!message?.out,
    mediaKind: media.kind,
    mediaMime: media.mime,
    mediaFileName: media.fileName,
    mediaSize: media.size,
    mediaDuration: media.duration,
    edited: message?.editDate != null,
    replyToId: stringValue(message?.replyTo?.replyToMsgId),
    reactions: serializeReactions(message?.reactions),
  };
}

function messagePreview(message: any) {
  if (!message) return "";
  if (message.message) return String(message.message);
  const kind = mediaDetails(message).kind;
  if (kind === "photo") return "Photo";
  if (kind === "video") return "Video";
  if (kind === "voice") return "Voice message";
  if (kind === "sticker") return "Sticker";
  if (kind) return "Attachment";
  if (message.action) return "Service message";
  return "";
}

export function serializeDialog(dialog: any) {
  const entity = dialog?.entity;
  const className = String(entity?.className || "");
  const peer = peerRefFromEntity(entity);
  if (!peer) return null;
  const name =
    dialog.title ||
    (entity.firstName
      ? `${entity.firstName} ${entity.lastName || ""}`.trim()
      : entity.username || "Unknown");
  const isUser = className === "User";
  const isChannel = className === "Channel" && !!entity.broadcast;
  const isGroup = className === "Chat" || (className === "Channel" && !entity.broadcast);
  const muteUntil = dialog?.dialog?.notifySettings?.muteUntil;
  return {
    id: `${peer.type}:${peer.id}`,
    peer,
  name,
  photoId: entity.photo?.photoId != null ? String(entity.photo.photoId) : undefined,
  lastMessage: messagePreview(dialog.message),
    lastMessageDate: dialog.message?.date ? Number(dialog.message.date) * 1000 : null,
    unreadCount: Number(dialog.unreadCount || 0),
    isOnline: isUser && entity.status?.className === "UserStatusOnline",
    isUser,
    isGroup,
    isChannel,
    isPinned: !!dialog.pinned,
    isMuted: muteUntil != null && Number(muteUntil) !== 0,
  };
}

export function serializeUpdate(update: any) {
  return {
    className: update?.className,
    userId: stringValue(update?.userId),
    chatId: stringValue(update?.chatId),
    channelId: stringValue(update?.channelId),
    peer: peerRefFromEntity(update?.peer),
    action: update?.action ? { className: update.action.className } : undefined,
    maxId: Number(update?.maxId || 0),
    messageId: stringValue(update?.messageId ?? update?.msgId),
    reactions: serializeReactions(update?.reactions),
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
  return String((error as any)?.errorMessage || (error as any)?.message || "");
}
