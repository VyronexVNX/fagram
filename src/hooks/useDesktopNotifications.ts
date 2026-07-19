import { useEffect, useRef } from "react";
import { subscribeNewMessages } from "@/lib/telegram/dialogs";

/**
 * Desktop notifications for incoming Telegram messages.
 * Fires when the tab is hidden OR the sender isn't the currently open chat.
 * Requests permission lazily on the first invocation.
 */
export function useDesktopNotifications(opts: {
  enabled: boolean;
  activePeerId?: string | null;
}) {
  const { enabled, activePeerId } = opts;
  const activeRef = useRef<string | null>(null);
  activeRef.current = activePeerId || null;

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined" || !("Notification" in window)) return;

    if (Notification.permission === "default") {
      // Request lazily — browsers block automatic prompts, so this is fine to call once.
      Notification.requestPermission().catch(() => {});
    }

    let unsub: (() => void) | null = null;
    subscribeNewMessages((evt) => {
      const msg: any = evt.message;
      if (!msg || msg.out) return; // ignore our own messages
      const peerId = String(
        msg.peerId?.userId ?? msg.peerId?.chatId ?? msg.peerId?.channelId ?? ""
      );
      const isActiveChat = peerId === activeRef.current;
      const tabVisible = document.visibilityState === "visible";
      if (isActiveChat && tabVisible) return;

      if (Notification.permission !== "granted") return;

      const sender: any = evt.message?.sender;
      const title =
        sender?.title ||
        [sender?.firstName, sender?.lastName].filter(Boolean).join(" ") ||
        sender?.username ||
        "Fagram";
      const body = msg.message || (msg.media ? "📎 Sent an attachment" : "New message");

      try {
        const n = new Notification(title, {
          body: body.slice(0, 140),
          tag: `fagram:${peerId}`,
          icon: "/favicon.ico",
          silent: false,
        });
        n.onclick = () => {
          window.focus();
          n.close();
        };
      } catch {
        /* ignore */
      }
    })
      .then((u) => (unsub = u))
      .catch(() => {});

    return () => {
      if (unsub) unsub();
    };
  }, [enabled]);
}
