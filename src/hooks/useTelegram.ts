import { useCallback, useEffect, useState } from "react";
import {
  getConnectionState,
  getTelegramSession,
  onConnectionState,
  reloadForAccountChange,
  TelegramBackendUnavailableError,
  type ConnectionState,
  type TelegramAccount,
} from "@/lib/telegram/client";
import { logout as telegramLogout } from "@/lib/telegram/auth";

export type TgStatus = "loading" | "signed_out" | "signed_in" | "error";

export function useTelegram() {
  const [status, setStatus] = useState<TgStatus>("loading");
  const [me, setMe] = useState<TelegramAccount | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionState>(getConnectionState());

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const session = await getTelegramSession();
      if (!session.authorized || !session.user) {
        setMe(null);
        setError(session.error || null);
        setStatus("signed_out");
        return;
      }
      setMe(session.user);
      setStatus("signed_in");
    } catch (cause) {
      if (cause instanceof TelegramBackendUnavailableError) {
        setMe(null);
        setError(cause.message);
        setStatus("signed_out");
        return;
      }
      setError(cause instanceof Error ? cause.message : "Failed to connect to Telegram.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onConnectionState(setConnection);
    void refresh();
    return unsubscribe;
  }, [refresh]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("fagram-account-change");
    channel.onmessage = () => window.location.reload();
    return () => channel.close();
  }, []);

  const signOut = useCallback(async () => {
    setStatus("loading");
    try {
      await telegramLogout();
      reloadForAccountChange();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out. Try again.");
      setStatus("error");
    }
  }, []);

  return { status, me, error, connection, refresh, signOut };
}
