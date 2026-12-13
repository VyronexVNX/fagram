import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2, Plus, Trash2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PhoneLoginFlow } from "@/components/auth/PhoneLoginFlow";
import { reloadForAccountChange, requestTelegramAuth } from "@/lib/telegram/client";

type Account = { id: string; firstName: string; lastName: string; username: string };

export function AccountManager({ currentId, signedIn = false }: { currentId?: string; signedIn?: boolean }) {
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["telegram-accounts"],
    queryFn: () => requestTelegramAuth<{ accounts: Account[]; limit?: number }>("accounts"),
    retry: false,
    staleTime: 0,
  });
  const accounts = data?.accounts || [];

  async function switchAccount(accountId: string) {
    setBusy(accountId);
    try {
      await requestTelegramAuth("switchAccount", { accountId });
      reloadForAccountChange();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not switch accounts.");
      setBusy(null);
    }
  }

  async function removeAccount(account: Account) {
    const name = [account.firstName, account.lastName].filter(Boolean).join(" ") || account.username || "this account";
    if (!window.confirm(`Remove ${name} from this browser?`)) return;
    setBusy(account.id);
    try {
      const result = await requestTelegramAuth<{ wasCurrent: boolean }>("removeAccount", { accountId: account.id });
      if (result.wasCurrent) reloadForAccountChange();
      else {
        await refetch();
        setBusy(null);
      }
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not remove this account.");
      setBusy(null);
    }
  }

  if (!signedIn && !isLoading && accounts.length === 0 && !error) return null;

  return (
    <section className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 sm:p-6" aria-labelledby="accounts-heading">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><UsersRound className="size-5" aria-hidden="true" /></span>
        <div className="flex flex-col gap-1">
          <h2 id="accounts-heading" className="font-display text-base font-semibold">Telegram accounts</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">Switch between up to 20 accounts on this browser.</p>
        </div>
      </div>
      {isLoading && <p role="status" className="text-sm text-muted-foreground">Loading accounts…</p>}
      {error && <div role="alert" className="flex flex-col items-start gap-2 text-sm text-destructive"><p>{error instanceof Error ? error.message : "Saved accounts are unavailable. Your current session is unaffected."}</p><Button variant="outline" size="sm" onClick={() => void refetch()}>Try again</Button></div>}
      {accounts.length > 0 && <ul className="flex flex-col gap-2" aria-label="Saved Telegram accounts">
        {accounts.map((account) => {
          const name = [account.firstName, account.lastName].filter(Boolean).join(" ") || account.username || "Telegram account";
          const active = account.id === currentId;
          return <li key={account.id} className="flex items-center gap-3 rounded-2xl border border-border p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
            <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-semibold">{name}</span><span className="truncate text-xs text-muted-foreground">{active ? "Current account" : account.username ? `@${account.username}` : "Saved account"}</span></span>
            {active ? <Check className="size-4 shrink-0 text-primary" aria-label="Current account" /> : <Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={() => void switchAccount(account.id)}>{busy === account.id ? <Loader2 className="animate-spin" aria-hidden="true" /> : "Switch"}<span className="sr-only"> to {name}</span></Button>}
            <Button type="button" size="icon" variant="ghost" disabled={!!busy} onClick={() => void removeAccount(account)} aria-label={`Remove ${name}`}><Trash2 aria-hidden="true" /></Button>
          </li>;
        })}
      </ul>}
      {signedIn && !error && !isLoading && (adding ? <div className="flex flex-col gap-4 border-t border-border pt-5"><h3 className="text-sm font-semibold">Add a Telegram account</h3><PhoneLoginFlow onSignedIn={reloadForAccountChange} /><Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button></div> : <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">{accounts.length} of 20 accounts</p><Button type="button" variant="outline" disabled={accounts.length >= 20} onClick={() => setAdding(true)}><Plus aria-hidden="true" /> Add account</Button></div>)}
    </section>
  );
}
