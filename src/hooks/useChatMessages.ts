import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getHistory,
  sendText,
  sendMedia,
  downloadMessageMedia,
  subscribeNewMessages,
  subscribeRawUpdates,
  sendTypingAction,
  markRead,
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
  if (update?.peer?.id != null) return String(update.peer.id);
  const peer = update?.peer;
  if (peer) return String(peer.userId ?? peer.chatId ?? peer.channelId ?? "");
  return "";
}

function mergeReloadedHistory(previous: ChatMessage[], latest: ChatMessage[]) {
  const latestIds = new Set(latest.map((message) => message.id));
  const transient = previous.filter((message) => message.pending || message.failed);
  return [...latest, ...transient.filter((message) => !latestIds.has(message.id))];
}

export function useChatMessages(peer: any | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [peerTyping, setPeerTyping] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);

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
    void getHistory(peer, { limit: PAGE_SIZE })
      .then((history) => {
        if (cancelled) return;
        setMessages(history);
        setHasMore(history.length >= PAGE_SIZE);
        void markRead(peer, 0);
      })
      .catch((error) => console.error("getHistory failed:", error))
      .finally(() => !cancelled && setLoading(false));

    const targetId = peerIdOf(peer);
    let unsubscribeMessages: (() => void) | null = null;
    let unsubscribeUpdates: (() => void) | null = null;

    void subscribeNewMessages((event) => {
      if (event?.type === "reconnected") {
        void getHistory(peer, { limit: PAGE_SIZE }).then((history) => {
          if (!cancelled) setMessages((previous) => mergeReloadedHistory(previous, history));
        }).catch(() => {});
        return;
      }

      const message = event?.message as ChatMessage | undefined;
      if (!message) return;
      const eventPeerId = String(message.peerId ?? "");
      if (eventPeerId !== targetId) return;

      const mediaKind = message.mediaKind as MediaKind;
      setMessages((previous) => {
        if (previous.some((item) => item.id === String(message.id))) return previous;
        return [...previous, {
          ...message,
          id: String(message.id),
          content: message.content || "",
          senderId: String(message.senderId || "them"),
          senderName: senderNameFromEvent(event),
          timestamp: message.timestamp instanceof Date ? message.timestamp : new Date(message.timestamp),
          isRead: false,
          out: !!message.out,
          mediaKind,
        }];
      });

      if (!message.out) {
        setPeerTyping(false);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        void markRead(peer, Number(message.id));
      }
    }).then((unsubscribe) => {
      unsubscribeMessages = unsubscribe;
    }).catch(() => {});

    void subscribeRawUpdates((update) => {
      const className = update?.className || "";
      const updateId = updatePeerId(update);
      if (!updateId || updateId !== targetId) return;

      if (
        className === "UpdateUserTyping" ||
        className === "UpdateChatUserTyping" ||
        className === "UpdateChannelUserTyping"
      ) {
        if (update.action?.className === "SendMessageCancelAction") {
          setPeerTyping(false);
          return;
        }
        setPeerTyping(true);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setPeerTyping(false), 6000);
        return;
      }

      if (className === "UpdateReadHistoryOutbox" || className === "UpdateReadChannelOutbox") {
        const maxId = Number(update.maxId ?? 0);
        if (!maxId) return;
        setMessages((previous) => previous.map((message) =>
          message.out && !message.isRead && Number(message.id) <= maxId
            ? { ...message, isRead: true }
            : message
        ));
      }
    }).then((unsubscribe) => {
      unsubscribeUpdates = unsubscribe;
    }).catch(() => {});

    return () => {
      cancelled = true;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      unsubscribeMessages?.();
      unsubscribeUpdates?.();
    };
  }, [peer]);

  const loadOlder = useCallback(async () => {
    if (!peer || loadingMore || !hasMore || messages.length === 0) return;
    const loadedIds = messages.filter((message) => !message.pending).map((message) => Number(message.id));
    const oldestId = Math.min(...loadedIds);
    if (!oldestId || !Number.isFinite(oldestId)) return;
    setLoadingMore(true);
    try {
      const older = await getHistory(peer, { limit: PAGE_SIZE, offsetId: oldestId });
      if (older.length === 0) {
        setHasMore(false);
      } else {
        setMessages((previous) => {
          const existing = new Set(previous.map((message) => message.id));
          return [...older.filter((message) => !existing.has(message.id)), ...previous];
        });
        if (older.length < PAGE_SIZE) setHasMore(false);
      }
    } catch (error) {
      console.error("loadOlder failed:", error);
    } finally {
      setLoadingMore(false);
    }
  }, [peer, loadingMore, hasMore, messages]);

  const send = useCallback(async (text: string) => {
    if (!peer || !text.trim()) return;
    const temporaryId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const optimistic: ChatMessage = {
      id: temporaryId,
      content: text,
      senderId: "me",
      timestamp: new Date(),
      isRead: false,
      out: true,
      pending: true,
    };
    setMessages((previous) => [...previous, optimistic]);
    void sendTypingAction(peer, false);
    lastTypingSent.current = 0;

    try {
      const sent = await sendText(peer, text);
      setMessages((previous) => {
        const withoutTemporary = previous.filter((message) => message.id !== temporaryId);
        if (withoutTemporary.some((message) => message.id === sent.id)) return withoutTemporary;
        return [...withoutTemporary, sent];
      });
    } catch (error) {
      console.error("sendText failed:", error);
      setMessages((previous) => previous.map((message) =>
        message.id === temporaryId ? { ...message, pending: false, failed: true } : message
      ));
    }
  }, [peer]);

  const sendAttachment = useCallback(async (file: File, caption?: string) => {
    if (!peer) return;
    const temporaryId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const kind: MediaKind = file.type.startsWith("image/")
      ? "photo"
      : file.type.startsWith("video/")
      ? "video"
      : "document";
    const previewUrl = URL.createObjectURL(file);
    const optimistic: ChatMessage = {
      id: temporaryId,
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
    setMessages((previous) => [...previous, optimistic]);

    try {
      const sent = await sendMedia(peer, file, caption);
      setMessages((previous) => {
        const withoutTemporary = previous.filter((message) => message.id !== temporaryId);
        if (withoutTemporary.some((message) => message.id === sent.id)) return withoutTemporary;
        return [...withoutTemporary, sent];
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send attachment.");
      setMessages((previous) => previous.map((message) =>
        message.id === temporaryId ? { ...message, pending: false, failed: true } : message
      ));
    }
  }, [peer]);

  const retryFailed = useCallback(async (messageId: string) => {
    const message = messages.find((item) => item.id === messageId);
    if (!message || !message.failed) return;
    if (message.mediaKind) {
      toast.error("Choose the attachment again to retry sending it.");
      return;
    }
    setMessages((previous) => previous.map((item) =>
      item.id === messageId ? { ...item, failed: false, pending: true } : item
    ));
    try {
      const sent = await sendText(peer, message.content);
      setMessages((previous) => previous.map((item) => item.id === messageId ? sent : item));
    } catch {
      setMessages((previous) => previous.map((item) =>
        item.id === messageId ? { ...item, pending: false, failed: true } : item
      ));
    }
  }, [messages, peer]);

  const loadMedia = useCallback(async (messageId: string) => {
    if (!peer) return;
    const message = messages.find((item) => item.id === messageId);
    if (!message || message.mediaUrl) return;
    const url = await downloadMessageMedia(peer, messageId);
    if (!url) return;
    setMessages((previous) => previous.map((item) => item.id === messageId ? { ...item, mediaUrl: url } : item));
  }, [peer, messages]);

  const notifyTyping = useCallback(() => {
    if (!peer) return;
    const now = Date.now();
    if (now - lastTypingSent.current < 4000) return;
    lastTypingSent.current = now;
    void sendTypingAction(peer, true);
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
