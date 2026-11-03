import { useCallback, useEffect, useState } from "react";
import {
  getConnectionState,
  getTelegramSession,
  onConnectionState,
  TelegramBackendUnavailableError,
  type ConnectionState,
} from "@/lib/telegram/client";
import { logout as telegramLogout } from "@/lib/telegram/auth";

export type TgStatus = "loading" | "signed_out" | "signed_in" | "error";

export function useTelegram() {
  const [status, setStatus] = useState<TgStatus>("loading");
  const [me, setMe] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionState>(getConnectionState());

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const session = await getTelegramSession();
      if (!session.authorized || !session.user) {
        setMe(null);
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

  const signOut = useCallback(async () => {
    setStatus("loading");
    await telegramLogout();
    setMe(null);
    await refresh();
  }, [refresh]);

  return { status, me, error, connection, refresh, signOut };
}
