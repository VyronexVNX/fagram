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
      Notification.requestPermission().catch(() => {});
    }

    let unsub: (() => void) | null = null;
    subscribeNewMessages((event) => {
      const message = event?.message;
      if (!message || message.out) return;
      const peerId = String(message.peerId ?? message.peer?.id ?? "");
      const isActiveChat = peerId === activeRef.current;
      const tabVisible = document.visibilityState === "visible";
      if (isActiveChat && tabVisible) return;
      if (Notification.permission !== "granted") return;

      const title = message.senderName || "Fagram";
      const body = message.content || (message.mediaKind ? "Sent an attachment" : "New message");
      try {
        const notification = new Notification(title, {
          body: body.slice(0, 140),
          tag: `fagram:${peerId}`,
          icon: "/favicon.ico",
          silent: false,
        });
        notification.onclick = () => {
          window.focus();
          notification.close();
        };
      } catch {
        // Browser notifications may be unavailable in restricted contexts.
      }
    })
      .then((unsubscribe) => (unsub = unsubscribe))
      .catch(() => {});

    return () => {
      if (unsub) unsub();
    };
  }, [enabled]);
}
