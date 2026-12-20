import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getHistory,
  sendText,
  sendMedia,
  sendVoiceNote as sendTelegramVoiceNote,
  editMessageText,
  deleteMessagesFor,
  sendReaction,
  sendSticker as sendTelegramSticker,
  sendCustomEmoji as sendTelegramCustomEmoji,
  sendGif as sendTelegramGif,
  downloadMessageMedia,
  subscribeNewMessages,
  subscribeRawUpdates,
  sendTypingAction,
  markRead,
  senderNameFromEvent,
  type ChatMessage,
  type MediaKind,
  type StickerItem,
  type TelegramPeerRef,
} from "@/lib/telegram/dialogs";
import type { TelegramRawUpdate } from "@/lib/telegram/client";

const PAGE_SIZE = 30;

function peerKeyOf(peer: unknown): string {
  if (!peer || typeof peer !== "object") return "";
  const value = peer as { type?: unknown; id?: unknown };
  return typeof value.type === "string" && value.id != null ? `${value.type}:${value.id}` : "";
}

function updatePeerKey(update: TelegramRawUpdate): string {
  const peerKey = peerKeyOf(update.peer);
  if (peerKey) return peerKey;
  if (update.userId != null) return `user:${update.userId}`;
  if (update.chatId != null) return `group:${update.chatId}`;
  if (update.channelId != null) return `channel:${update.channelId}`;
  return "";
}

function mergeReloadedHistory(previous: ChatMessage[], latest: ChatMessage[]) {
  const latestIds = new Set(latest.map((message) => message.id));
  const transient = previous.filter((message) => message.pending || message.failed);
  return [...latest, ...transient.filter((message) => !latestIds.has(message.id))];
}

export function useChatMessages(peer: TelegramPeerRef | null) {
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

    const targetKey = peerKeyOf(peer);
    let unsubscribeMessages: (() => void) | null = null;
    let unsubscribeUpdates: (() => void) | null = null;

    void subscribeNewMessages((event) => {
      if (event?.type === "reconnected") {
        void getHistory(peer, { limit: PAGE_SIZE }).then((history) => {
          if (!cancelled) setMessages((previous) => mergeReloadedHistory(previous, history));
        }).catch(() => {});
        return;
      }

      const message = event.message as (ChatMessage & { peer?: TelegramPeerRef }) | undefined;
      if (!message) return;
      if (peerKeyOf(message.peer) !== targetKey) return;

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
      const updateKey = updatePeerKey(update);
      if (!updateKey || updateKey !== targetKey) return;

      if (className === "UpdateMessageReactions") {
        const messageId = String(update.messageId || "");
        if (!messageId) return;
        setMessages((previous) => previous.map((message) =>
          message.id === messageId
            ? { ...message, reactions: Array.isArray(update.reactions) ? update.reactions : [] }
            : message
        ));
        return;
      }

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

  const send = useCallback(async (text: string, replyToId?: string) => {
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
      replyToId,
    };
    setMessages((previous) => [...previous, optimistic]);
    void sendTypingAction(peer, false);
    lastTypingSent.current = 0;

    try {
      const sent = await sendText(peer, text, replyToId);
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

  const sendAttachment = useCallback(async (file: File, caption?: string, replyToId?: string) => {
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
      replyToId,
    };
    setMessages((previous) => [...previous, optimistic]);

    try {
      const sent = await sendMedia(peer, file, caption, replyToId);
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

  const sendVoice = useCallback(async (file: File, duration: number, replyToId?: string) => {
    if (!peer) return;
    try {
      const sent = await sendTelegramVoiceNote(peer, file, duration, replyToId);
      setMessages((previous) => previous.some((message) => message.id === sent.id)
        ? previous
        : [...previous, sent]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send voice note.");
    }
  }, [peer]);

  const sendSticker = useCallback(async (sticker: StickerItem) => {
    if (!peer) return;
    try {
      const sent = await sendTelegramSticker(peer, sticker);
      setMessages((previous) => previous.some((message) => message.id === sent.id)
        ? previous
        : [...previous, sent]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send sticker.");
    }
  }, [peer]);

  const sendCustomEmoji = useCallback(async (emoji: string, documentId: string) => {
    if (!peer) return;
    try {
      const sent = await sendTelegramCustomEmoji(peer, emoji, documentId);
      setMessages((previous) => previous.some((message) => message.id === sent.id)
        ? previous
        : [...previous, sent]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send custom emoji.");
    }
  }, [peer]);

  const sendGif = useCallback(async (queryId: string, resultId: string) => {
    if (!peer) return;
    try {
      await sendTelegramGif(peer, queryId, resultId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to send GIF.");
    }
  }, [peer]);

  const edit = useCallback(async (messageId: string, text: string) => {
    if (!peer) return false;
    try {
      const updated = await editMessageText(peer, messageId, text);
      setMessages((previous) => previous.map((message) => message.id === messageId
        ? {
            ...message,
            ...updated,
            id: message.id,
            senderId: message.senderId,
            senderName: updated.senderName || message.senderName,
            isRead: message.isRead,
            out: message.out,
            reactions: updated.reactions ?? message.reactions,
          }
        : message
      ));
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to edit message.");
      return false;
    }
  }, [peer]);

  const remove = useCallback(async (messageId: string) => {
    if (!peer) return;
    try {
      await deleteMessagesFor(peer, [messageId]);
      setMessages((previous) => previous.filter((message) => message.id !== messageId));
      toast.success("Message deleted.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete message.");
    }
  }, [peer]);

  const react = useCallback(async (messageId: string, emoji: string) => {
    if (!peer) return;
    const message = messages.find((item) => item.id === messageId);
    if (!message) return;
    const currentReaction = message.reactions?.find((reaction) => reaction.chosen);
    const nextEmoji = currentReaction?.emoji === emoji ? null : emoji;

    try {
      await sendReaction(peer, messageId, nextEmoji);
      setMessages((previous) => previous.map((item) => {
        if (item.id !== messageId) return item;
        const reactions = new Map((item.reactions || []).map((reaction) => [reaction.emoji, { ...reaction }]));
        if (currentReaction) {
          const previousReaction = reactions.get(currentReaction.emoji);
          if (previousReaction) {
            previousReaction.count -= 1;
            previousReaction.chosen = false;
            if (previousReaction.count <= 0) reactions.delete(currentReaction.emoji);
          }
        }
        if (nextEmoji) {
          const nextReaction = reactions.get(nextEmoji);
          if (nextReaction) {
            nextReaction.count += 1;
            nextReaction.chosen = true;
          } else {
            reactions.set(nextEmoji, { emoji: nextEmoji, count: 1, chosen: true });
          }
        }
        return { ...item, reactions: Array.from(reactions.values()) };
      }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add reaction.");
    }
  }, [messages, peer]);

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
      const sent = await sendText(peer, message.content, message.replyToId);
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
    sendVoice,
    sendSticker,
    sendCustomEmoji,
    sendGif,
    edit,
    remove,
    react,
    retryFailed,
    loadMedia,
    loadOlder,
    peerTyping,
    notifyTyping,
  };
}
