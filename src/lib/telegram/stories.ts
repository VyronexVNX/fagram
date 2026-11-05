import { requestTelegram } from "./client";

export type StoryPeer = {
  type: "user" | "group" | "channel";
  id: string;
  accessHash?: string;
  self?: boolean;
};

export type TelegramStory = {
  id: number;
  caption: string;
  date: number;
  expiresAt: number;
  isRead: boolean;
  mediaKind: "photo" | "video" | "other";
  mediaMime: string;
};

export type TelegramStoryGroup = {
  peer: StoryPeer;
  name: string;
  username?: string;
  isOwn: boolean;
  hasUnread: boolean;
  stories: TelegramStory[];
};

export type TelegramStoriesResponse = {
  count: number;
  state: string;
  hasMore: boolean;
  groups: TelegramStoryGroup[];
};

const MAX_STORY_BYTES = 3 * 1024 * 1024;
const storyMediaCache = new Map<string, string>();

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
  if (!file.size || file.size > MAX_STORY_BYTES) throw new Error("Story photos must be between 1 byte and 3 MB.");
  const supportedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!supportedTypes.includes(file.type)) throw new Error("Choose a JPEG, PNG, or WebP photo.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

export function getTelegramStories() {
  return requestTelegram<TelegramStoriesResponse>("listStories");
}

export async function getTelegramStoryMedia(peer: StoryPeer, storyId: number) {
  const cacheKey = `${peer.type}:${peer.id}:${storyId}`;
  const cached = storyMediaCache.get(cacheKey);
  if (cached) return cached;
  const result = await requestTelegram<{ base64: string; mimeType: string } | null>("downloadStoryMedia", { peer, storyId });
  if (!result?.base64) throw new Error("This story media is no longer available.");
  const url = URL.createObjectURL(base64ToBlob(result.base64, result.mimeType));
  storyMediaCache.set(cacheKey, url);
  return url;
}

export function markTelegramStoriesRead(peer: StoryPeer, maxId: number) {
  return requestTelegram<{ success: boolean }>("markStoriesRead", { peer, maxId });
}

export async function publishTelegramStory(file: File, caption: string, privacy: "contacts" | "everyone") {
  const base64 = await fileToBase64(file);
  return requestTelegram<{ success: boolean }>("sendStory", {
    fileName: file.name,
    mimeType: file.type,
    base64,
    caption: caption.trim(),
    privacy,
  });
}
