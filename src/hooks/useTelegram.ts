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

  const refresh = useCallback(async (): Promise<{ success: boolean; error?: string }> => {
    setError(null);
    try {
      const session = await getTelegramSession();
      if (!session.authorized || !session.user) {
        setMe(null);
        setStatus("signed_out");
        return { success: true };
      }
      setMe(session.user);
      setStatus("signed_in");
      return { success: true };
    } catch (cause) {
      if (cause instanceof TelegramBackendUnavailableError) {
        setError(cause.message);
        setStatus((current) => current === "signed_in" ? current : "signed_out");
        return { success: false, error: cause.message };
      }
      const message = cause instanceof Error ? cause.message : "Failed to connect to Telegram.";
      setError(message);
      setStatus((current) => current === "signed_in" ? current : "error");
      return { success: false, error: message };
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onConnectionState(setConnection);
    void refresh();
    return unsubscribe;
  }, [refresh]);

  const signOut = useCallback(async (): Promise<{ success: boolean; error?: string }> => {
    setError(null);
    try {
      await telegramLogout();
      setMe(null);
      setStatus("signed_out");
      return { success: true };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not sign out of Telegram.";
      setError(message);
      setStatus((current) => current === "loading" ? "signed_in" : current);
      return { success: false, error: message };
    }
  }, []);

  return { status, me, error, connection, refresh, signOut };
}
