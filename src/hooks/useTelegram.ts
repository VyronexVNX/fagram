import { useCallback, useEffect, useState } from "react";
import { getClient, getSavedSession, clearSession, resetClient } from "@/lib/telegram/client";
import { logout as tgLogout } from "@/lib/telegram/auth";

export type TgStatus = "loading" | "signed_out" | "signed_in" | "error";

export function useTelegram() {
  const [status, setStatus] = useState<TgStatus>("loading");
  const [me, setMe] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      if (!getSavedSession()) {
        // Still connect (unauthenticated) so we can call sendCode later
        await getClient();
        setStatus("signed_out");
        return;
      }
      const client = await getClient();
      const authed = await client.isUserAuthorized();
      if (!authed) {
        clearSession();
        setStatus("signed_out");
        return;
      }
      const user = await client.getMe();
      setMe(user);
      setStatus("signed_in");
    } catch (e: any) {
      console.error("Telegram init error:", e);
      setError(e?.message || "Failed to connect to Telegram");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    setStatus("loading");
    await tgLogout();
    setMe(null);
    await refresh();
  }, [refresh]);

  return { status, me, error, refresh, signOut };
}
