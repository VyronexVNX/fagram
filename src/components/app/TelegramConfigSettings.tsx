import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { requestTelegram, subscribeNewMessages, subscribeRawUpdates } from "@/lib/telegram/client";

type TelegramConfig = {
  messageLengthMax: number;
  chatSizeMax: number | null;
  megagroupSizeMax: number | null;
  aboutLengthDefault: number;
  aboutLengthPremium: number;
  captionLengthDefault: number;
  captionLengthPremium: number;
  mtprotoSource: "live" | "cached" | "default";
  appSource: "live" | "cached" | "default";
};

export function TelegramConfigSettings({ accountId }: { accountId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["telegram-config", accountId];
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: () => requestTelegram<TelegramConfig>("getClientConfig"),
    enabled: Boolean(accountId),
    retry: false,
  });

  useEffect(() => {
    if (!accountId) return;
    let disposed = false;
    const cleanups: Array<() => void> = [];
    const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["telegram-config", accountId] });
    const addCleanup = (unsubscribe: () => void) => {
      if (disposed) unsubscribe();
      else cleanups.push(unsubscribe);
    };
    void subscribeRawUpdates((update) => {
      if (update?.className === "UpdateConfig") invalidate();
    }).then(addCleanup);
    void subscribeNewMessages((event) => {
      if (event?.type === "reconnected") invalidate();
    }).then(addCleanup);
    return () => {
      disposed = true;
      cleanups.forEach((unsubscribe) => unsubscribe());
    };
  }, [accountId, queryClient]);

  return (
    <section className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 sm:p-6" aria-labelledby="telegram-config-heading">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><RefreshCw className="size-5" aria-hidden="true" /></span>
        <div className="flex flex-col gap-1">
          <h2 id="telegram-config-heading" className="font-display text-base font-semibold">Telegram limits</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">Read-only configuration from your Telegram connection. Values refresh automatically.</p>
        </div>
      </div>
      {isLoading && <p className="text-sm text-muted-foreground" role="status">Loading Telegram configuration…</p>}
      {isError && <p className="text-sm text-muted-foreground" role="status">Telegram configuration is unavailable right now.</p>}
      {data && (
        <>
          <dl className="flex flex-col gap-3 border-t border-border pt-5 text-sm">
            <div className="flex justify-between gap-4"><dt>Message length</dt><dd className="text-right text-muted-foreground">{data.messageLengthMax.toLocaleString()} characters</dd></div>
            <div className="flex justify-between gap-4"><dt>Caption length</dt><dd className="text-right text-muted-foreground">{data.captionLengthDefault.toLocaleString()} standard / {data.captionLengthPremium.toLocaleString()} Premium</dd></div>
            <div className="flex justify-between gap-4"><dt>Bio length</dt><dd className="text-right text-muted-foreground">{data.aboutLengthDefault.toLocaleString()} standard / {data.aboutLengthPremium.toLocaleString()} Premium</dd></div>
            {data.chatSizeMax !== null && <div className="flex justify-between gap-4"><dt>Basic group size</dt><dd className="text-right text-muted-foreground">{data.chatSizeMax.toLocaleString()}</dd></div>}
            {data.megagroupSizeMax !== null && <div className="flex justify-between gap-4"><dt>Supergroup size</dt><dd className="text-right text-muted-foreground">{data.megagroupSizeMax.toLocaleString()}</dd></div>}
          </dl>
          {(data.mtprotoSource !== "live" || data.appSource !== "live") && <p className="text-xs leading-relaxed text-muted-foreground">Some values use cached data or defaults because Telegram configuration is unavailable.</p>}
          <p className="text-xs leading-relaxed text-muted-foreground">Telegram limits may differ by account or conversation. Fagram may impose additional limits.</p>
        </>
      )}
    </section>
  );
}
