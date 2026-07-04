import { useCallback, useEffect, useState } from "react";
import { getHistory, sendText, subscribeNewMessages, type ChatMessage } from "@/lib/telegram/dialogs";

export function useChatMessages(peer: any | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!peer) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getHistory(peer, 50)
      .then((h) => {
        if (!cancelled) setMessages(h);
      })
      .catch((e) => console.error("getHistory failed:", e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    let unsub: (() => void) | null = null;
    subscribeNewMessages((evt) => {
      const msg: any = evt.message;
      if (!msg) return;
      const peerId = String((peer as any).id);
      const evtPeerId = String(
        msg.peerId?.userId ?? msg.peerId?.chatId ?? msg.peerId?.channelId ?? ""
      );
      if (evtPeerId !== peerId) return;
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
    })
      .then((u) => {
        unsub = u;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [peer]);

  const send = useCallback(
    async (text: string) => {
      if (!peer || !text.trim()) return;
      try {
        const msg = await sendText(peer, text);
        setMessages((prev) => [...prev, msg]);
      } catch (e) {
        console.error("sendText failed:", e);
      }
    },
    [peer]
  );

  return { messages, loading, send };
}
