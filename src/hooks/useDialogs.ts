import { useEffect, useState, useCallback } from "react";
import { listDialogs, subscribeNewMessages, type DialogItem } from "@/lib/telegram/dialogs";

export function useDialogs(enabled: boolean) {
  const [dialogs, setDialogs] = useState<DialogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const d = await listDialogs();
      setDialogs(d);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load Telegram conversations.");
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    let unsub: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    subscribeNewMessages(() => {
      // Debounce re-fetch of dialog list on new message
      if (timer) clearTimeout(timer);
      timer = setTimeout(refresh, 400);
    })
      .then((u) => {
        unsub = u;
      })
      .catch(() => {});
    return () => {
      if (unsub) unsub();
      if (timer) clearTimeout(timer);
    };
  }, [enabled, refresh]);

  return { dialogs, loading, error, refresh };
}
