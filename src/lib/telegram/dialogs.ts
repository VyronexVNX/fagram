import { Api } from "telegram";
import type { NewMessageEvent } from "telegram/events";
import { NewMessage } from "telegram/events";
import { getClient } from "./client";

export interface DialogItem {
  id: string;
  peer: any; // Telegram InputPeer entity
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

export interface ChatMessage {
  id: string;
  content: string;
  senderId: string;
  timestamp: Date;
  isRead: boolean;
  out: boolean;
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
  const dialogs = await client.getDialogs({ limit: 60 });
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
      isOnline:
        isUser && entity.status?.className === "UserStatusOnline",
      isUser,
      isGroup,
      isChannel,
    });
  }
  return items;
}

export async function getHistory(peer: any, limit = 50): Promise<ChatMessage[]> {
  const client = await getClient();
  const messages = await client.getMessages(peer, { limit });
  return messages
    .filter((m: any) => m && (m.message || m.media || m.action))
    .map((m: any) => ({
      id: String(m.id),
      content: messagePreview(m),
      senderId: String(m.senderId ?? m.fromId?.userId ?? m.peerId?.userId ?? "me"),
      timestamp: new Date((m.date || 0) * 1000),
      isRead: !m.unread,
      out: !!m.out,
    }))
    .reverse();
}

export async function sendText(peer: any, text: string) {
  const client = await getClient();
  const res: any = await client.sendMessage(peer, { message: text });
  return {
    id: String(res.id),
    content: text,
    senderId: "me",
    timestamp: new Date((res.date || Math.floor(Date.now() / 1000)) * 1000),
    isRead: false,
    out: true,
  } as ChatMessage;
}

export async function subscribeNewMessages(
  cb: (evt: NewMessageEvent) => void
): Promise<() => void> {
  const client = await getClient();
  const handler = (evt: NewMessageEvent) => cb(evt);
  client.addEventHandler(handler, new NewMessage({}));
  return () => client.removeEventHandler(handler, new NewMessage({}));
}

/** Subscribe to ALL raw Telegram updates (typing, read receipts, presence, …). */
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

/** Tell the peer we are typing (or cancel). Safe to call frequently — Telegram
 *  throttles server-side and the call is fire-and-forget. */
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
    /* ignore — non-critical */
  }
}

/** Mark all messages in a peer as read up to `maxId` (0 = latest). */
export async function markRead(peer: any, maxId = 0): Promise<void> {
  try {
    const client = await getClient();
    if (peer?.className === "Channel") {
      await client.invoke(
        new Api.channels.ReadHistory({ channel: peer, maxId })
      );
    } else {
      await client.invoke(new Api.messages.ReadHistory({ peer, maxId }));
    }
  } catch {
    /* ignore */
  }
}
