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
  isPinned: boolean;
  isMuted: boolean;
}

export type MediaKind =
  | "photo"
  | "video"
  | "document"
  | "voice"
  | "sticker"
  | "gif"
  | null;

export interface MessageReaction {
  emoji: string; // unicode emoticon, or "custom:<documentId>" for premium reactions
  count: number;
  chosen: boolean;
}

export interface ReplySnippet {
  name?: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  content: string;
  senderId: string;
  senderName?: string;
  timestamp: Date;
  isRead: boolean;
  out: boolean;
  mediaKind?: MediaKind;
  mediaUrl?: string; // resolved blob URL once downloaded
  mediaMime?: string;
  mediaFileName?: string;
  mediaSize?: number;
  mediaDuration?: number; // seconds (voice/audio/video)
  pending?: boolean; // optimistic, not yet ack'd by Telegram
  failed?: boolean; // send failed after retries
  edited?: boolean;
  replyToId?: string;
  reactions?: MessageReaction[];
}

export interface SearchHit {
  id: string;
  name: string;
  username?: string;
  avatarUrl?: string;
  peer: any;
  isUser: boolean;
  isGroup: boolean;
  isChannel: boolean;
}

export interface StickerItem {
  id: string;
  emoji: string;
  setName?: string;
  isAnimated: boolean;
  isVideo: boolean;
  w?: number;
  h?: number;
  doc: any;
}

function messagePreview(m: any): string {
  if (!m) return "";
  if (m.message) return m.message;
  if (m.media) {
    const t = m.media.className || "Media";
    if (t.includes("Photo")) return "📷 Photo";
    if (t.includes("Document")) {
      const kind = detectMediaKind(m).kind;
      if (kind === "sticker") {
        const attr = m.media.document?.attributes?.find(
          (a: any) => a.className === "DocumentAttributeSticker"
        );
        return attr?.alt || "Sticker";
      }
      if (kind === "gif") return "GIF";
      if (kind === "voice") return "🎤 Voice message";
      if (kind === "video") return "🎬 Video";
      if (kind === "photo") return "📷 Photo";
      return "📎 Document";
    }
    if (t.includes("WebPage")) return m.message || "🔗 Link";
    if (t.includes("Poll")) return "📊 Poll";
    return `[${t}]`;
  }
  if (m.action) return `[${m.action.className || "Service message"}]`;
  return "";
}

export function previewText(m: ChatMessage): string {
  if (m.content) return m.content;
  switch (m.mediaKind) {
    case "photo":
      return "📷 Photo";
    case "sticker":
      return "Sticker";
    case "gif":
      return "GIF";
    case "voice":
      return "🎤 Voice message";
    case "video":
      return "🎬 Video";
    case "document":
      return `📎 ${m.mediaFileName || "Document"}`;
    default:
      return "";
  }
}

function detectMediaKind(m: any): {
  kind: MediaKind;
  mime?: string;
  fileName?: string;
  size?: number;
  duration?: number;
  w?: number;
  h?: number;
} {
  if (!m?.media) return { kind: null };
  const media = m.media;
  if (media.className?.includes("Photo")) return { kind: "photo", mime: "image/jpeg" };
  if (media.className?.includes("Document")) {
    const doc = media.document;
    const attrs: any[] = doc?.attributes || [];
    const mime: string = doc?.mimeType || "";
    const nameAttr = attrs.find((a) => a.className === "DocumentAttributeFilename");
    const fileName = nameAttr?.fileName;
    const size = Number(doc?.size ?? 0);
    const has = (cls: string) => attrs.some((a) => a.className === cls);
    const audioAttr = attrs.find((a) => a.className === "DocumentAttributeAudio");
    const videoAttr = attrs.find((a) => a.className === "DocumentAttributeVideo");

    if (has("DocumentAttributeAnimated")) return { kind: "gif", mime, fileName, size };
    if (has("DocumentAttributeSticker")) {
      const img = attrs.find((a) => a.className === "DocumentAttributeImageSize");
      return { kind: "sticker", mime, fileName, size, w: img?.w, h: img?.h };
    }
    if (audioAttr) {
      const voice = !!audioAttr.voice;
      const duration = audioAttr.duration ? Number(audioAttr.duration) : undefined;
      if (voice) return { kind: "voice", mime, fileName, size, duration };
      return { kind: "document", mime, fileName: audioAttr.title || fileName, size, duration };
    }
    if (videoAttr) {
      const duration = videoAttr.duration ? Number(videoAttr.duration) : undefined;
      return { kind: "video", mime, fileName, size, duration, w: videoAttr.w, h: videoAttr.h };
    }
    if (mime.startsWith("image/")) return { kind: "photo", mime, fileName, size };
    if (mime.startsWith("video/")) return { kind: "video", mime, fileName, size };
    if (mime.startsWith("audio/")) return { kind: "document", mime, fileName, size };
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

function parseReactions(reactions: any): MessageReaction[] | undefined {
  const results = reactions?.results;
  if (!results || results.length === 0) return undefined;
  return results.map((rc: any) => {
    const r = rc.reaction;
    const emoji =
      r?.className === "ReactionEmoji" ? r.emoticon : `custom:${r?.documentId ?? ""}`;
    return {
      emoji,
      count: Number(rc.count ?? 0),
      chosen: rc.chosenOrder != null,
    };
  });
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
    const muteUntil = (d as any)?.dialog?.notifySettings?.muteUntil;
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
      isPinned: !!d.pinned,
      isMuted: muteUntil != null && Number(muteUntil) !== 0,
    });
  }
  return items;
}

export function mapMessage(m: any): ChatMessage {
  const { kind, mime, fileName, size, duration } = detectMediaKind(m);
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
    mediaDuration: duration,
    edited: m.editDate != null,
    replyToId:
      m.replyTo?.replyToMsgId != null ? String(m.replyTo.replyToMsgId) : undefined,
    reactions: parseReactions(m.reactions),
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

/** Search messages inside one chat. Newest first. */
export async function searchMessages(
  peer: any,
  query: string,
  limit = 30
): Promise<ChatMessage[]> {
  if (!query.trim()) return [];
  const client = await getClient();
  const messages = await client.getMessages(peer, { search: query.trim(), limit });
  return messages
    .filter((m: any) => m && (m.message || m.media))
    .map(mapMessage);
}

/** Global search across contacts, users, groups and channels. */
export async function searchGlobal(query: string, limit = 20): Promise<SearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const client = await getClient();
  const res: any = await client.invoke(
    new Api.contacts.Search({ q, limit })
  );
  const hits: SearchHit[] = [];
  for (const u of res?.users || []) {
    if (!u) continue;
    hits.push({
      id: String(u.id),
      name: `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.username || "Unknown",
      username: u.username,
      peer: u,
      isUser: true,
      isGroup: false,
      isChannel: false,
    });
  }
  for (const c of res?.chats || []) {
    if (!c) continue;
    hits.push({
      id: String(c.id),
      name: c.title || c.username || "Unknown",
      username: c.username,
      peer: c,
      isUser: false,
      isGroup: c.className === "Chat" || (c.className === "Channel" && !c.broadcast),
      isChannel: c.className === "Channel" && !!c.broadcast,
    });
  }
  return hits.slice(0, limit);
}

/** Resolve reply snippets (who/what was replied to) for a batch of message ids. */
export async function resolveReplySnippets(
  peer: any,
  ids: string[]
): Promise<Record<string, ReplySnippet>> {
  const numeric = ids.map(Number).filter((n) => Number.isFinite(n) && n > 0);
  if (numeric.length === 0) return {};
  const out: Record<string, ReplySnippet> = {};
  try {
    const client = await getClient();
    const messages = await client.getMessages(peer, { ids: numeric });
    for (const m of messages) {
      if (!m) continue;
      out[String(m.id)] = { name: senderNameOf(m), text: messagePreview(m) };
    }
  } catch (e) {
    console.warn("resolveReplySnippets failed:", e);
  }
  return out;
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

// ---------- sending ----------

export async function sendText(
  peer: any,
  text: string,
  replyToId?: string
): Promise<ChatMessage> {
  const client = await getClient();
  const res: any = await client.sendMessage(peer, {
    message: text,
    ...(replyToId ? { replyTo: Number(replyToId) } : {}),
  });
  const mapped = mapMessage(res);
  return { ...mapped, senderId: "me", out: true };
}

export async function editMessageText(
  peer: any,
  messageId: string,
  text: string
): Promise<ChatMessage> {
  const client = await getClient();
  const res: any = await client.editMessage(peer, {
    message: Number(messageId),
    text,
  });
  return mapMessage(res);
}

export async function deleteMessagesFor(peer: any, ids: string[]): Promise<void> {
  const client = await getClient();
  await client.deleteMessages(peer, ids.map(Number), { revoke: true });
}

export async function forwardMessages(
  fromPeer: any,
  messageIds: string[],
  toPeer: any
): Promise<ChatMessage[]> {
  const client = await getClient();
  const res: any = await client.forwardMessages(toPeer, {
    fromPeer,
    messages: messageIds.map(Number),
  });
  return (Array.isArray(res) ? res : [res]).map(mapMessage);
}

const QUICK_REACTIONS = ["👍", "❤️", "🔥", "🥳", "👍", "😁", "😢", "💩"];
export const DEFAULT_REACTIONS = Array.from(new Set(["👍", "❤️", "🔥", "🥳", "😁", "😢", "😮", "💩"]));

export async function sendReaction(
  peer: any,
  messageId: string,
  emoji: string | null
): Promise<void> {
  const client = await getClient();
  await client.invoke(
    new Api.messages.SendReaction({
      peer,
      msgId: Number(messageId),
      reaction: emoji ? [new Api.ReactionEmoji({ emoticon: emoji })] : [],
      addToRecent: true,
    })
  );
}

export async function sendMedia(
  peer: any,
  file: File,
  caption?: string,
  replyToId?: string
): Promise<ChatMessage> {
  const client = await getClient();
  const res: any = await client.sendFile(peer, {
    file,
    caption: caption || "",
    forceDocument: !file.type.startsWith("image/") && !file.type.startsWith("video/"),
    ...(replyToId ? { replyTo: Number(replyToId) } : {}),
  });
  const kind: MediaKind = file.type.startsWith("image/")
    ? "photo"
    : file.type.startsWith("video/")
    ? "video"
    : "document";
  const localUrl = URL.createObjectURL(file);
  const cacheKey = `${peer?.id}:${res.id}`;
  mediaBlobCache.set(cacheKey, localUrl);
  const mapped = mapMessage(res);
  return {
    ...mapped,
    senderId: "me",
    out: true,
    mediaKind: mapped.mediaKind ?? kind,
    mediaUrl: localUrl,
    mediaMime: mapped.mediaMime ?? file.type,
    mediaFileName: mapped.mediaFileName ?? file.name,
    mediaSize: mapped.mediaSize ?? file.size,
  };
}

export async function sendVoiceNote(
  peer: any,
  file: File,
  duration: number,
  replyToId?: string
): Promise<ChatMessage> {
  const client = await getClient();
  const localUrl = URL.createObjectURL(file);
  const res: any = await client.sendFile(peer, {
    file,
    voiceNote: true,
    attributes: [
      new Api.DocumentAttributeAudio({
        voice: true,
        duration: Math.max(1, Math.round(duration)),
      }),
    ],
    ...(replyToId ? { replyTo: Number(replyToId) } : {}),
  });
  const mapped = mapMessage(res);
  const cacheKey = `${peer?.id}:${res.id}`;
  mediaBlobCache.set(cacheKey, localUrl);
  return {
    ...mapped,
    senderId: "me",
    out: true,
    mediaKind: "voice",
    mediaUrl: localUrl,
  };
}

// ---------- stickers ----------

function docToSticker(doc: any): StickerItem | null {
  if (!doc) return null;
  const attrs: any[] = doc.attributes || [];
  const stickerAttr = attrs.find((a) => a.className === "DocumentAttributeSticker");
  if (!stickerAttr) return null;
  const img = attrs.find((a) => a.className === "DocumentAttributeImageSize");
  return {
    id: String(doc.id),
    emoji: stickerAttr.alt || "🙂",
    setName: stickerAttr.stickerset?.shortName,
    isAnimated: attrs.some((a) => a.className === "DocumentAttributeAnimated"),
    isVideo: attrs.some((a) => a.className === "DocumentAttributeVideo"),
    w: img?.w,
    h: img?.h,
    doc,
  };
}

/** Recent + installed sticker sets, deduped, capped. */
export async function getStickers(cap = 300): Promise<StickerItem[]> {
  const client = await getClient();
  const byId = new Map<string, StickerItem>();
  const push = (doc: any) => {
    const s = docToSticker(doc);
    if (s && !byId.has(s.id)) byId.set(s.id, s);
  };
  try {
    const res: any = await client.invoke(new Api.messages.GetRecentStickers({ hash: 0 }));
    (res?.stickers || []).forEach(push);
  } catch {
    /* recent stickers may be empty/flood — ignore */
  }
  if (byId.size < 30) {
    try {
      const res: any = await client.invoke(new Api.messages.GetAllStickers({ hash: 0 }));
      (res?.sets || []).forEach((set: any) => (set?.documents || []).forEach(push));
    } catch {
      /* ignore */
    }
  }
  return Array.from(byId.values()).slice(0, cap);
}

const stickerThumbCache = new Map<string, string>();
export async function downloadStickerThumb(sticker: StickerItem): Promise<string | undefined> {
  const cached = stickerThumbCache.get(sticker.id);
  if (cached) return cached;
  try {
    const client = await getClient();
    const buf: any = await client.downloadMedia(sticker.doc, { thumb: -1 });
    if (!buf || buf.length === 0) return;
    const blob = new Blob([buf as ArrayBuffer], {
      type: sticker.isVideo ? "video/webm" : "image/webp",
    });
    const url = URL.createObjectURL(blob);
    stickerThumbCache.set(sticker.id, url);
    return url;
  } catch {
    return undefined;
  }
}

export async function sendSticker(peer: any, sticker: StickerItem): Promise<ChatMessage> {
  const client = await getClient();
  const res: any = await client.sendFile(peer, { file: sticker.doc });
  return { ...mapMessage(res), senderId: "me", out: true };
}

// ---------- chat management ----------

export async function pinDialog(peer: any, pin: boolean): Promise<void> {
  const client = await getClient();
  await client.pinDialogs([peer], pin);
}

export async function muteDialog(peer: any, mute: boolean): Promise<void> {
  const client = await getClient();
  await client.muteDialogs([peer], mute);
}

// ---------- realtime subscriptions ----------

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

export { mediaBlobCache };
