import { Api } from "telegram";
import type { NewMessageEvent } from "telegram/events";
import { NewMessage } from "telegram/events";
import { getClient } from "./client";

export interface DialogItem {
  id: string;
  peer: any;
  name: string;
  avatarUrl?: string;
  lastMessage: string;
  lastMessageDate: Date | null;
  unreadCount: number;
  isOnline: boolean;
  isUser: boolean;
  isGroup: boolean;
  isChannel: boolean;
}

export type MediaKind = "photo" | "video" | "document" | "voice" | "sticker" | null;

export interface ChatMessage {
  id: string;
  content: string;
  senderId: string;
  senderName?: string;
  timestamp: Date;
  isRead: boolean;
  out: boolean;
  mediaKind?: MediaKind;
  mediaUrl?: string;          // resolved blob URL once downloaded
  mediaMime?: string;
  mediaFileName?: string;
  mediaSize?: number;
  pending?: boolean;          // optimistic, not yet ack'd by Telegram
  failed?: boolean;           // send failed after retries
}

function messagePreview(m: any): string {
  if (!m) return "";
  if (m.message) return m.message;
  if (m.media) {
    const t = m.media.className || "Media";
    if (t.includes("Photo")) return "📷 Photo";
    if (t.includes("Document")) return "📎 Document";
    if (t.includes("WebPage")) return m.message || "🔗 Link";
    if (t.includes("Poll")) return "📊 Poll";
    return `[${t}]`;
  }
  if (m.action) return `[${m.action.className || "Service message"}]`;
  return "";
}

function detectMediaKind(m: any): { kind: MediaKind; mime?: string; fileName?: string; size?: number } {
  if (!m?.media) return { kind: null };
  const media = m.media;
  if (media.className?.includes("Photo")) return { kind: "photo", mime: "image/jpeg" };
  if (media.className?.includes("Document")) {
    const doc = media.document;
    const mime: string = doc?.mimeType || "";
    const nameAttr = doc?.attributes?.find((a: any) => a.className === "DocumentAttributeFilename");
    const fileName = nameAttr?.fileName;
    const size = Number(doc?.size ?? 0);
    if (mime.startsWith("image/")) return { kind: "photo", mime, fileName, size };
    if (mime.startsWith("video/")) return { kind: "video", mime, fileName, size };
    if (mime.startsWith("audio/") || doc?.attributes?.some((a: any) => a.className === "DocumentAttributeAudio"))
      return { kind: "voice", mime, fileName, size };
    if (doc?.attributes?.some((a: any) => a.className === "DocumentAttributeSticker"))
      return { kind: "sticker", mime, fileName, size };
    return { kind: "document", mime, fileName, size };
  }
  return { kind: null };
}

function senderNameOf(m: any): string | undefined {
  const s = m?.sender;
  if (!s) return undefined;
  if (s.firstName || s.lastName) return `${s.firstName || ""} ${s.lastName || ""}`.trim();
  return s.title || s.username || undefined;
}

const avatarCache = new Map<string, string>();

async function getAvatar(entity: any): Promise<string | undefined> {
  const key = String(entity?.id ?? "");
  if (!key) return;
  if (avatarCache.has(key)) return avatarCache.get(key);
  try {
    const client = await getClient();
    const buf = await client.downloadProfilePhoto(entity, { isBig: false });
    if (buf && buf.length > 0) {
      const blob = new Blob([buf as unknown as ArrayBuffer], { type: "image/jpeg" });
      const url = URL.createObjectURL(blob);
      avatarCache.set(key, url);
      return url;
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

export async function listDialogs(): Promise<DialogItem[]> {
  const client = await getClient();
  const dialogs = await client.getDialogs({ limit: 80 });
  const items: DialogItem[] = [];
  for (const d of dialogs) {
    const entity: any = d.entity;
    if (!entity) continue;
    const name =
      d.title ||
      (entity.firstName
        ? `${entity.firstName} ${entity.lastName || ""}`.trim()
        : entity.username || "Unknown");
    const isUser = entity.className === "User";
    const isChannel = entity.className === "Channel" && entity.broadcast;
    const isGroup =
      entity.className === "Chat" ||
      (entity.className === "Channel" && !entity.broadcast);
    const avatar = await getAvatar(entity);
    items.push({
      id: String(entity.id),
      peer: entity,
      name,
      avatarUrl: avatar,
      lastMessage: messagePreview(d.message),
      lastMessageDate: d.message?.date ? new Date(d.message.date * 1000) : null,
      unreadCount: d.unreadCount || 0,
      isOnline: isUser && entity.status?.className === "UserStatusOnline",
      isUser,
      isGroup,
      isChannel,
    });
  }
  return items;
}

function mapMessage(m: any): ChatMessage {
  const { kind, mime, fileName, size } = detectMediaKind(m);
  return {
    id: String(m.id),
    content: m.message || (kind ? "" : messagePreview(m)),
    senderId: String(m.senderId ?? m.fromId?.userId ?? m.peerId?.userId ?? "me"),
    senderName: senderNameOf(m),
    timestamp: new Date((m.date || 0) * 1000),
    isRead: !m.unread,
    out: !!m.out,
    mediaKind: kind,
    mediaMime: mime,
    mediaFileName: fileName,
    mediaSize: size,
  };
}

/**
 * Paginated history fetch. Pass `offsetId = firstLoadedMessageId` to load
 * older messages above the current window (used for infinite scroll).
 */
export async function getHistory(
  peer: any,
  opts: { limit?: number; offsetId?: number } = {}
): Promise<ChatMessage[]> {
  const { limit = 30, offsetId = 0 } = opts;
  const client = await getClient();
  const messages = await client.getMessages(peer, { limit, offsetId });
  return messages
    .filter((m: any) => m && (m.message || m.media || m.action))
    .map(mapMessage)
    .reverse();
}

/** Download the full media blob for a message. Returns an object URL. */
const mediaBlobCache = new Map<string, string>();
export async function downloadMessageMedia(
  peer: any,
  messageId: number | string
): Promise<string | undefined> {
  const cacheKey = `${peer?.id}:${messageId}`;
  const cached = mediaBlobCache.get(cacheKey);
  if (cached) return cached;
  try {
    const client = await getClient();
    const [msg] = await client.getMessages(peer, { ids: Number(messageId) });
    if (!msg?.media) return;
    const buf: any = await client.downloadMedia(msg, {});
    if (!buf || buf.length === 0) return;
    const { mime } = detectMediaKind(msg);
    const blob = new Blob([buf as ArrayBuffer], { type: mime || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    mediaBlobCache.set(cacheKey, url);
    return url;
  } catch (e) {
    console.warn("downloadMessageMedia failed:", e);
  }
}

export async function sendText(peer: any, text: string): Promise<ChatMessage> {
  const client = await getClient();
  const res: any = await client.sendMessage(peer, { message: text });
  return {
    id: String(res.id),
    content: text,
    senderId: "me",
    timestamp: new Date((res.date || Math.floor(Date.now() / 1000)) * 1000),
    isRead: false,
    out: true,
  };
}

export async function sendMedia(
  peer: any,
  file: File,
  caption?: string
): Promise<ChatMessage> {
  const client = await getClient();
  // GramJS accepts a File/Blob directly as `file`.
  const res: any = await client.sendFile(peer, {
    file,
    caption: caption || "",
    forceDocument: !file.type.startsWith("image/"),
  });
  const kind: MediaKind = file.type.startsWith("image/")
    ? "photo"
    : file.type.startsWith("video/")
    ? "video"
    : "document";
  // Pre-seed a local blob URL so we don't need to re-download our own upload.
  const localUrl = URL.createObjectURL(file);
  const cacheKey = `${peer?.id}:${res.id}`;
  mediaBlobCache.set(cacheKey, localUrl);
  return {
    id: String(res.id),
    content: caption || "",
    senderId: "me",
    timestamp: new Date((res.date || Math.floor(Date.now() / 1000)) * 1000),
    isRead: false,
    out: true,
    mediaKind: kind,
    mediaUrl: localUrl,
    mediaMime: file.type,
    mediaFileName: file.name,
    mediaSize: file.size,
  };
}

export async function subscribeNewMessages(
  cb: (evt: NewMessageEvent) => void
): Promise<() => void> {
  const client = await getClient();
  const handler = (evt: NewMessageEvent) => cb(evt);
  client.addEventHandler(handler, new NewMessage({}));
  return () => client.removeEventHandler(handler, new NewMessage({}));
}

export async function subscribeRawUpdates(
  cb: (update: any) => void
): Promise<() => void> {
  const client = await getClient();
  const handler = (update: any) => {
    try {
      cb(update);
    } catch (e) {
      console.warn("raw update handler failed:", e);
    }
  };
  (client as any).addEventHandler(handler);
  return () => (client as any).removeEventHandler(handler);
}

export async function sendTypingAction(peer: any, typing = true): Promise<void> {
  try {
    const client = await getClient();
    await client.invoke(
      new Api.messages.SetTyping({
        peer,
        action: typing
          ? new Api.SendMessageTypingAction()
          : new Api.SendMessageCancelAction(),
      })
    );
  } catch {
    /* ignore */
  }
}

export async function markRead(peer: any, maxId = 0): Promise<void> {
  try {
    const client = await getClient();
    if (peer?.className === "Channel") {
      await client.invoke(new Api.channels.ReadHistory({ channel: peer, maxId }));
    } else {
      await client.invoke(new Api.messages.ReadHistory({ peer, maxId }));
    }
  } catch {
    /* ignore */
  }
}

/** Best-effort sender-name resolver used by NewMessage events. */
export function senderNameFromEvent(evt: any): string | undefined {
  return senderNameOf(evt?.message);
}

export function mediaKindFromMessage(m: any): MediaKind {
  return detectMediaKind(m).kind;
}
