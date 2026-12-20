import {
  requestTelegram,
  subscribeNewMessages as subscribeToNewMessages,
  subscribeRawUpdates as subscribeToRawUpdates,
  type TelegramMessageEvent,
  type TelegramRawUpdate,
} from "./client";

export interface DialogItem {
  id: string;
  peer: TelegramPeerRef;
  name: string;
  avatarUrl?: string;
  photoId?: string;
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

export type TelegramProfile = {
  id: string;
  firstName?: string;
  lastName?: string;
  name: string;
  username?: string;
  usernames?: string[];
  phone?: string;
  about?: string;
  birthday?: { day: number; month: number; year?: number };
  status?: { kind: "online" | "offline" | "recently" | "lastWeek" | "lastMonth"; wasOnline?: number };
  commonChatsCount?: number;
  membersCount?: number;
  photoUrl?: string;
  kind: "user" | "group" | "channel";
  verified: boolean;
  premium?: boolean;
  bot?: boolean;
};

export function getPeerProfile(peer?: TelegramPeerRef): Promise<TelegramProfile> {
  return requestTelegram<TelegramProfile>("getPeerProfile", peer ? { peer } : { self: true });
}

export type MediaKind = "photo" | "video" | "document" | "voice" | "sticker" | "gif" | null;

export interface MessageReaction {
  emoji: string;
  count: number;
  chosen: boolean;
}

export interface ReplySnippet {
  name?: string;
  text: string;
}

export interface TelegramPeerRef {
  type: "user" | "group" | "channel";
  id: string;
  accessHash?: string;
  self?: boolean;
}

export interface ChatMessage {
  id: string;
  content: string;
  senderId: string;
  senderName?: string;
  peerId?: string;
  peer?: TelegramPeerRef;
  timestamp: Date;
  isRead: boolean;
  out: boolean;
  mediaKind?: MediaKind;
  mediaUrl?: string;
  mediaMime?: string;
  mediaFileName?: string;
  mediaSize?: number;
  mediaDuration?: number;
  pending?: boolean;
  failed?: boolean;
  edited?: boolean;
  replyToId?: string;
  reactions?: MessageReaction[];
}

export interface SearchHit {
  id: string;
  name: string;
  username?: string;
  avatarUrl?: string;
  peer: TelegramPeerRef;
  isUser: boolean;
  isGroup: boolean;
  isChannel: boolean;
}

export interface StickerDocument {
  id: string;
  accessHash: string;
  fileReference: string;
  dcId: number;
  mimeType: string;
  size: number;
  attributes: Array<Record<string, unknown>>;
}

export interface StickerItem {
  id: string;
  emoji: string;
  setName?: string;
  isCustomEmoji?: boolean;
  sourceEmoji?: string;
  isAnimated: boolean;
  isVideo: boolean;
  w?: number;
  h?: number;
  doc: StickerDocument;
}

export type EmojiScope = "emoji" | "status" | "profile";

export interface EmojiGroup {
  title: string;
  iconEmojiId: string;
  emoticons: string[];
}

export interface EmojiGroupsResponse {
  hash: number;
  groups: EmojiGroup[];
  notModified?: boolean;
}

export interface EmojiDocumentsResponse {
  hash: string;
  stickers: StickerItem[];
  notModified?: boolean;
}

export interface GifResult {
  id: string;
  title: string;
  description: string;
  type: string;
  thumbnail?: string;
}

export interface StickerPreview {
  id: string;
  url: string;
}

export interface GifResultsResponse {
  queryId: string;
  nextOffset: string;
  results: GifResult[];
}

const MAX_MEDIA_BYTES = 3 * 1024 * 1024;
export const mediaBlobCache = new Map<string, string>();

type LooseRecord = Record<string, unknown>;

function asRecord(value: unknown): LooseRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as LooseRecord : {};
}

function normalizeMessage(value: unknown): ChatMessage {
  const record = asRecord(value);
  return {
    ...record as Partial<ChatMessage>,
    id: String(record.id ?? ""),
    content: String(record.content ?? ""),
    senderId: String(record.senderId ?? "them"),
    peerId: record.peerId == null ? undefined : String(record.peerId),
    peer: record.peer && typeof record.peer === "object" ? record.peer as TelegramPeerRef : undefined,
    timestamp: record.timestamp instanceof Date
      ? record.timestamp
      : new Date(Number(record.timestamp) || 0),
    isRead: !!record.isRead,
    out: !!record.out,
  };
}

function normalizeDialog(value: unknown): DialogItem {
  const record = asRecord(value);
  return {
    ...record as Partial<DialogItem>,
    id: String(record.id ?? ""),
    peer: record.peer as TelegramPeerRef,
    name: String(record.name ?? "Unknown"),
    lastMessage: String(record.lastMessage ?? ""),
    unreadCount: Number(record.unreadCount ?? 0),
    isOnline: !!record.isOnline,
    isUser: !!record.isUser,
    isGroup: !!record.isGroup,
    isChannel: !!record.isChannel,
    isPinned: !!record.isPinned,
    isMuted: !!record.isMuted,
    lastMessageDate: record.lastMessageDate == null
      ? null
      : new Date(Number(record.lastMessageDate)),
  };
}

function previewMedia(kind?: MediaKind, fileName?: string) {
  if (kind === "photo") return "Photo";
  if (kind === "sticker") return "Sticker";
  if (kind === "gif") return "GIF";
  if (kind === "voice") return "Voice message";
  if (kind === "video") return "Video";
  if (kind === "document") return `Attachment${fileName ? `: ${fileName}` : ""}`;
  return "";
}

export function previewText(message: ChatMessage): string {
  return message.content || previewMedia(message.mediaKind, message.mediaFileName);
}

export function mapMessage(message: unknown): ChatMessage {
  return normalizeMessage(message);
}

export async function listDialogs(): Promise<DialogItem[]> {
  const dialogs = await requestTelegram<unknown[]>("listDialogs");
  return (dialogs || []).map(normalizeDialog);
}

export function getPeerPhotos(peers: TelegramPeerRef[]): Promise<(string | null)[]> {
  return requestTelegram<(string | null)[]>("getPeerPhotos", { peers });
}

export async function getHistory(
  peer: TelegramPeerRef,
  opts: { limit?: number; offsetId?: number } = {}
): Promise<ChatMessage[]> {
  const messages = await requestTelegram<unknown[]>("getHistory", { peer, ...opts });
  return (messages || []).map(normalizeMessage);
}

export async function searchMessages(peer: TelegramPeerRef, query: string, limit = 30): Promise<ChatMessage[]> {
  if (!query.trim()) return [];
  const messages = await requestTelegram<unknown[]>("searchMessages", { peer, query: query.trim(), limit });
  return (messages || []).map(normalizeMessage);
}

export async function searchGlobal(query: string, limit = 20): Promise<SearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  return requestTelegram<SearchHit[]>("searchGlobal", { query: q, limit });
}

export async function resolveReplySnippets(peer: TelegramPeerRef, ids: string[]): Promise<Record<string, ReplySnippet>> {
  const numeric = ids.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0).slice(0, 100);
  if (numeric.length === 0) return {};
  return requestTelegram<Record<string, ReplySnippet>>("resolveReplySnippets", { peer, ids: numeric });
}

function base64ToBlob(value: string, mimeType: string) {
  const binary = atob(value);
  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < binary.length; offset += 0x8000) {
    const end = Math.min(offset + 0x8000, binary.length);
    const bytes = new Uint8Array(end - offset);
    for (let index = offset; index < end; index += 1) bytes[index - offset] = binary.charCodeAt(index);
    chunks.push(bytes);
  }
  return new Blob(chunks as BlobPart[], { type: mimeType || "application/octet-stream" });
}

async function fileToBase64(file: File) {
  if (file.size > MAX_MEDIA_BYTES) throw new Error("Attachments must be 3 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

export async function downloadMessageMedia(peer: TelegramPeerRef, messageId: number | string): Promise<string | undefined> {
  const cacheKey = `${peer?.type || "peer"}:${peer?.id}:${messageId}`;
  const cached = mediaBlobCache.get(cacheKey);
  if (cached) return cached;
  try {
    const result = await requestTelegram<{ base64: string; mimeType: string } | null>("downloadMessageMedia", {
      peer,
      messageId: String(messageId),
    });
    if (!result?.base64) return;
    const url = URL.createObjectURL(base64ToBlob(result.base64, result.mimeType));
    mediaBlobCache.set(cacheKey, url);
    return url;
  } catch {
    return undefined;
  }
}

export async function sendText(peer: TelegramPeerRef, text: string, replyToId?: string): Promise<ChatMessage> {
  const result = await requestTelegram("sendText", { peer, text, replyToId });
  return { ...normalizeMessage(result), senderId: "me", out: true };
}

export async function editMessageText(peer: TelegramPeerRef, messageId: string, text: string): Promise<ChatMessage> {
  return normalizeMessage(await requestTelegram("editMessageText", { peer, messageId, text }));
}

export async function deleteMessagesFor(peer: TelegramPeerRef, ids: string[]): Promise<void> {
  await requestTelegram("deleteMessages", { peer, ids });
}

export async function forwardMessages(fromPeer: TelegramPeerRef, messageIds: string[], toPeer: TelegramPeerRef): Promise<ChatMessage[]> {
  const messages = await requestTelegram<unknown[]>("forwardMessages", { fromPeer, messageIds, toPeer });
  return (messages || []).map(normalizeMessage);
}

export async function sendReaction(peer: TelegramPeerRef, messageId: string, emoji: string | null): Promise<void> {
  await requestTelegram("sendReaction", { peer, messageId, emoji });
}

export async function sendMedia(peer: TelegramPeerRef, file: File, caption?: string, replyToId?: string): Promise<ChatMessage> {
  const base64 = await fileToBase64(file);
  const result = await requestTelegram("sendMedia", {
    peer,
    fileName: file.name,
    mimeType: file.type,
    base64,
    caption: caption || "",
    replyToId,
  });
  const localUrl = URL.createObjectURL(file);
  const message = normalizeMessage(result);
  mediaBlobCache.set(`${peer?.type || "peer"}:${peer?.id}:${message.id}`, localUrl);
  return {
    ...message,
    senderId: "me",
    out: true,
    mediaUrl: localUrl,
    mediaMime: message.mediaMime || file.type,
    mediaFileName: message.mediaFileName || file.name,
    mediaSize: message.mediaSize || file.size,
  };
}

export async function sendVoiceNote(peer: TelegramPeerRef, file: File, duration: number, replyToId?: string): Promise<ChatMessage> {
  const base64 = await fileToBase64(file);
  const result = await requestTelegram("sendVoiceNote", {
    peer,
    fileName: file.name,
    base64,
    duration,
    replyToId,
  });
  const localUrl = URL.createObjectURL(file);
  const message = normalizeMessage(result);
  mediaBlobCache.set(`${peer?.type || "peer"}:${peer?.id}:${message.id}`, localUrl);
  return { ...message, senderId: "me", out: true, mediaKind: "voice", mediaUrl: localUrl };
}

export async function getStickers(cap = 300): Promise<StickerItem[]> {
  return requestTelegram<StickerItem[]>("getStickers", { limit: cap });
}

export function getEmojiGroups(scope: EmojiScope, hash = 0): Promise<EmojiGroupsResponse> {
  return requestTelegram<EmojiGroupsResponse>("getEmojiGroups", { scope, hash });
}

export function getEmojiStickers(hash = "0"): Promise<EmojiDocumentsResponse> {
  return requestTelegram<EmojiDocumentsResponse>("getEmojiStickers", { hash });
}

export function getStickerCategory(emoticon: string, hash = "0"): Promise<EmojiDocumentsResponse> {
  return requestTelegram<EmojiDocumentsResponse>("getStickerCategory", { emoticon, hash });
}

export function getCustomEmoji(emoticon: string, hash = "0"): Promise<EmojiDocumentsResponse> {
  return requestTelegram<EmojiDocumentsResponse>("getCustomEmoji", { emoticon, hash });
}

export function getGifResults(peer: TelegramPeerRef, query: string, offset = ""): Promise<GifResultsResponse> {
  return requestTelegram<GifResultsResponse>("getGifResults", { peer, query, offset });
}

export async function sendGif(peer: TelegramPeerRef, queryId: string, resultId: string): Promise<void> {
  await requestTelegram("sendGif", { peer, queryId, resultId });
}

export async function sendCustomEmoji(peer: TelegramPeerRef, emoji: string, documentId: string): Promise<ChatMessage> {
  const result = await requestTelegram("sendCustomEmoji", { peer, emoji, documentId });
  return { ...normalizeMessage(result), senderId: "me", out: true };
}

export async function setEmojiStatus(documentId: string | null): Promise<void> {
  await requestTelegram("setEmojiStatus", { documentId });
}

export async function setProfileEmoji(documentId: string): Promise<void> {
  await requestTelegram("setProfileEmoji", { documentId });
}

export async function downloadStickerThumb(sticker: StickerItem): Promise<string | undefined> {
  try {
    const result = await requestTelegram<{ base64: string; mimeType: string } | null>("downloadStickerThumb", {
      stickerId: sticker.id,
      sourceEmoji: sticker.sourceEmoji,
      isCustomEmoji: sticker.isCustomEmoji,
    });
    if (!result?.base64) return;
    return URL.createObjectURL(base64ToBlob(result.base64, result.mimeType));
  } catch {
    return undefined;
  }
}

export async function downloadStickerThumbnails(stickers: StickerItem[]): Promise<StickerPreview[]> {
  if (stickers.length === 0) return [];
  const first = stickers[0];
  try {
    const result = await requestTelegram<{ thumbnails: Array<{ id: string; base64: string; mimeType: string }> }>("downloadStickerThumbnails", {
      ids: stickers.slice(0, 20).map((sticker) => sticker.id),
      sourceEmoji: first.sourceEmoji,
      isCustomEmoji: first.isCustomEmoji === true,
    });
    return (result.thumbnails || []).map((item) => ({
      id: item.id,
      url: `data:${item.mimeType};base64,${item.base64}`,
    }));
  } catch {
    return [];
  }
}

export async function sendSticker(peer: TelegramPeerRef, sticker: StickerItem): Promise<ChatMessage> {
  const result = await requestTelegram("sendSticker", { peer, sticker });
  return { ...normalizeMessage(result), senderId: "me", out: true };
}

export async function pinDialog(peer: TelegramPeerRef, pinned: boolean): Promise<void> {
  await requestTelegram("pinDialog", { peer, pinned });
}

export async function muteDialog(peer: TelegramPeerRef, muted: boolean): Promise<void> {
  await requestTelegram("muteDialog", { peer, muted });
}

export async function subscribeNewMessages(listener: (event: TelegramMessageEvent) => void): Promise<() => void> {
  return subscribeToNewMessages(listener);
}

export async function subscribeRawUpdates(listener: (update: TelegramRawUpdate) => void): Promise<() => void> {
  return subscribeToRawUpdates(listener);
}

export async function sendTypingAction(peer: TelegramPeerRef, typing = true): Promise<void> {
  try {
    await requestTelegram("sendTypingAction", { peer, typing });
  } catch {
    // Typing indicators are best effort.
  }
}

export async function markRead(peer: TelegramPeerRef, maxId = 0): Promise<void> {
  try {
    await requestTelegram("markRead", { peer, maxId });
  } catch {
    // Read acknowledgements are best effort.
  }
}

export function senderNameFromEvent(event: TelegramMessageEvent): string | undefined {
  const name = event.message?.senderName;
  return typeof name === "string" ? name : undefined;
}

export function mediaKindFromMessage(message: unknown): MediaKind {
  const kind = asRecord(message).mediaKind;
  return kind === "photo" || kind === "video" || kind === "document" || kind === "voice" || kind === "sticker" || kind === "gif"
    ? kind
    : null;
}
