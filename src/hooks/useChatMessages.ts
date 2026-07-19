import { useCallback, useEffect, useRef, useState } from "react";
import {
  getHistory,
  sendText,
  sendMedia,
  downloadMessageMedia,
  subscribeNewMessages,
  subscribeRawUpdates,
  sendTypingAction,
  markRead,
  mediaKindFromMessage,
  senderNameFromEvent,
  type ChatMessage,
  type MediaKind,
} from "@/lib/telegram/dialogs";

const PAGE_SIZE = 30;

function peerIdOf(peer: any): string {
  return String(peer?.id ?? "");
}

function updatePeerId(update: any): string {
  if (update?.userId != null) return String(update.userId);
  if (update?.chatId != null) return String(update.chatId);
  if (update?.channelId != null) return String(update.channelId);
  const p = update?.peer;
  if (p) return String(p.userId ?? p.chatId ?? p.channelId ?? "");
  return "";
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: any;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw lastErr;
}

export function useChatMessages(peer: any | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [peerTyping, setPeerTyping] = useState(false);
  const typingTimer = useRef<any>(null);
  const lastTypingSent = useRef(0);
  const peerRef = useRef<any>(null);
  peerRef.current = peer;

  useEffect(() => {
    if (!peer) {
      setMessages([]);
      setPeerTyping(false);
      setHasMore(true);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setHasMore(true);
    getHistory(peer, { limit: PAGE_SIZE })
      .then((h) => {
        if (cancelled) return;
        setMessages(h);
        setHasMore(h.length >= PAGE_SIZE);
        markRead(peer, 0);
      })
      .catch((e) => console.error("getHistory failed:", e))
      .finally(() => !cancelled && setLoading(false));

    const targetId = peerIdOf(peer);
    let unsubNew: (() => void) | null = null;
    let unsubRaw: (() => void) | null = null;

    subscribeNewMessages((evt) => {
      const msg: any = evt.message;
      if (!msg) return;
      const evtPeerId = String(
        msg.peerId?.userId ?? msg.peerId?.chatId ?? msg.peerId?.channelId ?? ""
      );
      if (evtPeerId !== targetId) return;
      const kind: MediaKind = mediaKindFromMessage(msg);
      setMessages((prev) => {
        if (prev.some((m) => m.id === String(msg.id))) return prev;
        return [
          ...prev,
          {
            id: String(msg.id),
            content: msg.message || "",
            senderId: String(msg.senderId ?? "them"),
            senderName: senderNameFromEvent(evt),
            timestamp: new Date((msg.date || 0) * 1000),
            isRead: false,
            out: !!msg.out,
            mediaKind: kind,
          },
        ];
      });
      if (!msg.out) {
        setPeerTyping(false);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        markRead(peer, msg.id);
      }
    })
      .then((u) => (unsubNew = u))
      .catch(() => {});

    subscribeRawUpdates((update) => {
      const cls = update?.className || "";
      const upId = updatePeerId(update);
      if (!upId || upId !== targetId) return;

      if (
        cls === "UpdateUserTyping" ||
        cls === "UpdateChatUserTyping" ||
        cls === "UpdateChannelUserTyping"
      ) {
        const isCancel = update.action?.className === "SendMessageCancelAction";
        if (isCancel) return setPeerTyping(false);
        setPeerTyping(true);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setPeerTyping(false), 6000);
        return;
      }

      if (cls === "UpdateReadHistoryOutbox" || cls === "UpdateReadChannelOutbox") {
        const maxId = Number(update.maxId ?? 0);
        if (!maxId) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.out && !m.isRead && Number(m.id) <= maxId ? { ...m, isRead: true } : m
          )
        );
      }
    })
      .then((u) => (unsubRaw = u))
      .catch(() => {});

    return () => {
      cancelled = true;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (unsubNew) unsubNew();
      if (unsubRaw) unsubRaw();
    };
  }, [peer]);

  const loadOlder = useCallback(async () => {
    if (!peer || loadingMore || !hasMore || messages.length === 0) return;
    const oldestId = Math.min(...messages.filter((m) => !m.pending).map((m) => Number(m.id)));
    if (!oldestId || !isFinite(oldestId)) return;
    setLoadingMore(true);
    try {
      const older = await getHistory(peer, { limit: PAGE_SIZE, offsetId: oldestId });
      if (older.length === 0) {
        setHasMore(false);
      } else {
        setMessages((prev) => {
          const existing = new Set(prev.map((m) => m.id));
          const merged = [...older.filter((m) => !existing.has(m.id)), ...prev];
          return merged;
        });
        if (older.length < PAGE_SIZE) setHasMore(false);
      }
    } catch (e) {
      console.error("loadOlder failed:", e);
    } finally {
      setLoadingMore(false);
    }
  }, [peer, loadingMore, hasMore, messages]);

  const send = useCallback(
    async (text: string) => {
      if (!peer || !text.trim()) return;
      const tempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const optimistic: ChatMessage = {
        id: tempId,
        content: text,
        senderId: "me",
        timestamp: new Date(),
        isRead: false,
        out: true,
        pending: true,
      };
      setMessages((prev) => [...prev, optimistic]);
      sendTypingAction(peer, false);
      lastTypingSent.current = 0;
      try {
        const real = await withRetry(() => sendText(peer, text));
        setMessages((prev) => prev.map((m) => (m.id === tempId ? real : m)));
      } catch (e) {
        console.error("sendText failed:", e);
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m))
        );
      }
    },
    [peer]
  );

  const sendAttachment = useCallback(
    async (file: File, caption?: string) => {
      if (!peer) return;
      const tempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const kind: MediaKind = file.type.startsWith("image/")
        ? "photo"
        : file.type.startsWith("video/")
        ? "video"
        : "document";
      const previewUrl = URL.createObjectURL(file);
      const optimistic: ChatMessage = {
        id: tempId,
        content: caption || "",
        senderId: "me",
        timestamp: new Date(),
        isRead: false,
        out: true,
        pending: true,
        mediaKind: kind,
        mediaUrl: previewUrl,
        mediaMime: file.type,
        mediaFileName: file.name,
        mediaSize: file.size,
      };
      setMessages((prev) => [...prev, optimistic]);
      try {
        const real = await withRetry(() => sendMedia(peer, file, caption), 1);
        setMessages((prev) => prev.map((m) => (m.id === tempId ? real : m)));
      } catch (e) {
        console.error("sendMedia failed:", e);
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m))
        );
      }
    },
    [peer]
  );

  const retryFailed = useCallback(
    async (messageId: string) => {
      const msg = messages.find((m) => m.id === messageId);
      if (!msg || !msg.failed) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, failed: false, pending: true } : m))
      );
      try {
        const real = await withRetry(() => sendText(peer, msg.content));
        setMessages((prev) => prev.map((m) => (m.id === messageId ? real : m)));
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, pending: false, failed: true } : m
          )
        );
      }
    },
    [messages, peer]
  );

  const loadMedia = useCallback(
    async (messageId: string) => {
      if (!peer) return;
      const msg = messages.find((m) => m.id === messageId);
      if (!msg || msg.mediaUrl) return;
      const url = await downloadMessageMedia(peer, messageId);
      if (!url) return;
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, mediaUrl: url } : m)));
    },
    [peer, messages]
  );

  const notifyTyping = useCallback(() => {
    if (!peer) return;
    const now = Date.now();
    if (now - lastTypingSent.current < 4000) return;
    lastTypingSent.current = now;
    sendTypingAction(peer, true);
  }, [peer]);

  return {
    messages,
    loading,
    loadingMore,
    hasMore,
    send,
    sendAttachment,
    retryFailed,
    loadMedia,
    loadOlder,
    peerTyping,
    notifyTyping,
  };
}
