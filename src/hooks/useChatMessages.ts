import { useCallback, useEffect, useRef, useState } from "react";
import {
  getHistory,
  sendText,
  subscribeNewMessages,
  subscribeRawUpdates,
  sendTypingAction,
  markRead,
  type ChatMessage,
} from "@/lib/telegram/dialogs";

function peerIdOf(peer: any): string {
  return String(peer?.id ?? "");
}

function updatePeerId(update: any): string {
  // UpdateUserTyping / UpdateShortMessage → userId
  if (update?.userId != null) return String(update.userId);
  // UpdateChatUserTyping → chatId
  if (update?.chatId != null) return String(update.chatId);
  // UpdateChannelUserTyping → channelId
  if (update?.channelId != null) return String(update.channelId);
  // UpdateReadHistoryInbox / Outbox / UpdateNewMessage → peer object
  const p = update?.peer;
  if (p) {
    return String(p.userId ?? p.chatId ?? p.channelId ?? "");
  }
  return "";
}

export function useChatMessages(peer: any | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const typingTimer = useRef<any>(null);
  const lastTypingSent = useRef(0);

  useEffect(() => {
    if (!peer) {
      setMessages([]);
      setPeerTyping(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getHistory(peer, 50)
      .then((h) => {
        if (!cancelled) {
          setMessages(h);
          // Mark whole history as read once loaded.
          markRead(peer, 0);
        }
      })
      .catch((e) => console.error("getHistory failed:", e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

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
      setMessages((prev) => [
        ...prev,
        {
          id: String(msg.id),
          content: msg.message || "[Media]",
          senderId: String(msg.senderId ?? "them"),
          timestamp: new Date((msg.date || 0) * 1000),
          isRead: false,
          out: !!msg.out,
        },
      ]);
      // If incoming (not from us), clear typing and mark as read.
      if (!msg.out) {
        setPeerTyping(false);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        markRead(peer, msg.id);
      }
    })
      .then((u) => {
        unsubNew = u;
      })
      .catch(() => {});

    subscribeRawUpdates((update) => {
      const cls = update?.className || "";
      const upId = updatePeerId(update);
      if (!upId || upId !== targetId) return;

      // ── Typing ────────────────────────────────────────────────────────────
      if (
        cls === "UpdateUserTyping" ||
        cls === "UpdateChatUserTyping" ||
        cls === "UpdateChannelUserTyping"
      ) {
        const action = update.action;
        const isCancel = action?.className === "SendMessageCancelAction";
        if (isCancel) {
          setPeerTyping(false);
          return;
        }
        setPeerTyping(true);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        // Telegram sends typing every ~5s; clear after 6s of silence.
        typingTimer.current = setTimeout(() => setPeerTyping(false), 6000);
        return;
      }

      // ── Read receipts (they read our outgoing messages up to maxId) ──────
      if (
        cls === "UpdateReadHistoryOutbox" ||
        cls === "UpdateReadChannelOutbox"
      ) {
        const maxId = Number(update.maxId ?? 0);
        if (!maxId) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.out && !m.isRead && Number(m.id) <= maxId ? { ...m, isRead: true } : m
          )
        );
      }
    })
      .then((u) => {
        unsubRaw = u;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (unsubNew) unsubNew();
      if (unsubRaw) unsubRaw();
    };
  }, [peer]);

  const send = useCallback(
    async (text: string) => {
      if (!peer || !text.trim()) return;
      try {
        // Cancel our typing indicator on send.
        sendTypingAction(peer, false);
        lastTypingSent.current = 0;
        const msg = await sendText(peer, text);
        setMessages((prev) => [...prev, msg]);
      } catch (e) {
        console.error("sendText failed:", e);
      }
    },
    [peer]
  );

  /** Throttled: call on every keystroke. Only pings Telegram every 4s. */
  const notifyTyping = useCallback(() => {
    if (!peer) return;
    const now = Date.now();
    if (now - lastTypingSent.current < 4000) return;
    lastTypingSent.current = now;
    sendTypingAction(peer, true);
  }, [peer]);

  return { messages, loading, send, peerTyping, notifyTyping };
}
