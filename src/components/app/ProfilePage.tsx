import { useState } from "react";
import { Check, Copy, ExternalLink, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProfileDetails } from "@/components/app/ProfileDetails";
import { TelegramMediaPicker } from "@/components/chat/TelegramMediaPicker";
import type { TelegramProfile } from "@/lib/telegram/dialogs";

type ProfileUser = Omit<Partial<TelegramProfile>, "id"> & { id?: string | number };

type ProfilePageProps = {
  user: ProfileUser;
  preview?: boolean;
  loading?: boolean;
  error?: boolean;
  onSetEmojiStatus?: (documentId: string | null) => Promise<void> | void;
  onSetProfileEmoji?: (documentId: string) => Promise<void> | void;
};

export function ProfilePage({
  user,
  preview = false,
  loading = false,
  error = false,
  onSetEmojiStatus,
  onSetProfileEmoji,
}: ProfilePageProps) {
  const [copied, setCopied] = useState(false);
  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || "Telegram user";
  const username = preview ? undefined : user.username?.replace(/^@/, "");
  const userId = preview ? "" : String(user.id || "");
  const initials = `${user.firstName?.[0] || ""}${user.lastName?.[0] || ""}`.toUpperCase() || user.username?.[0]?.toUpperCase() || "U";

  async function copyUserId() {
    if (!userId || !navigator.clipboard) return toast.error("Copy is not available in this browser.");
    try {
      await navigator.clipboard.writeText(userId);
      setCopied(true);
      toast.success("Telegram ID copied.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch { toast.error("Could not copy the Telegram ID."); }
  }

  return (
    <div className="scrollbar-hide h-full min-h-0 overflow-y-auto bg-background">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-5 py-8 pb-12 sm:px-10 sm:py-10">
        <header className="flex flex-col gap-2"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Your account</p><h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Your profile</h1><p className="text-sm leading-relaxed text-muted-foreground">{preview ? "A sample of your Telegram profile, right here in Fagram." : "Your Telegram identity, all in one place."}</p></header>
        <section className="overflow-hidden rounded-3xl border border-border bg-card">
          <div className="flex h-20 items-start justify-end bg-primary/10 p-5"><Badge variant="outline" className="gap-1.5 border-primary/30 text-primary"><ShieldCheck className="size-3" aria-hidden="true" />{preview ? "Preview" : "Telegram connected"}</Badge></div>
          <div className="flex flex-col gap-5 px-5 pb-6 sm:px-7">
            <Avatar className="-mt-10 size-20 border-4 border-card"><AvatarImage src={user.photoUrl} alt={`${displayName} profile photo`} /><AvatarFallback className="bg-primary text-2xl font-semibold text-primary-foreground">{initials}</AvatarFallback></Avatar>
            <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><h2 className="truncate font-display text-2xl font-semibold">{displayName}</h2><p className="mt-1 text-sm text-muted-foreground">{username ? `@${username}` : "No public username"}</p></div>{username && <Button asChild variant="outline" size="sm"><a href={`https://t.me/${encodeURIComponent(username)}`} target="_blank" rel="noopener noreferrer">View on Telegram <ExternalLink aria-hidden="true" /></a></Button>}</div>
            <div className="flex flex-wrap gap-2">{user.verified && <Badge variant="secondary">Verified</Badge>}{user.premium && <Badge variant="secondary">Telegram Premium</Badge>}{user.bot && <Badge variant="secondary">Bot</Badge>}</div>
          </div>
        </section>
        {!preview && (
          <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 sm:p-7">
            <div>
              <h2 className="font-display font-semibold">Emoji appearance</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Browse Telegram categories to set an emoji status or emoji profile photo.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <TelegramMediaPicker mode="status" onSetEmojiStatus={onSetEmojiStatus} />
              <TelegramMediaPicker mode="profile" onSetProfileEmoji={onSetProfileEmoji} />
            </div>
          </section>
        )}
        <section className="flex flex-col gap-1 rounded-3xl border border-border bg-card p-5 sm:p-7">
          <div className="flex items-center gap-3 pb-4"><span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><UserRound className="size-5" aria-hidden="true" /></span><div className="min-w-0 flex-1"><h2 className="font-display font-semibold">Account details</h2><p className="text-xs leading-relaxed text-muted-foreground">Managed through your Telegram account</p></div><Button type="button" variant="ghost" size="icon" onClick={copyUserId} disabled={!userId} aria-label="Copy Telegram ID">{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}</Button></div>
          {loading && <p role="status" className="pb-3 text-sm text-muted-foreground">Loading your profile details…</p>}
          {error && <p role="status" className="pb-3 text-sm text-muted-foreground">Some profile details could not be loaded. Try again later.</p>}
          <ProfileDetails profile={user} preview={preview} self />
          <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">Details depend on what Telegram makes available. Personal details remain managed in Telegram; use Emoji appearance above for category-based status and profile-photo choices.</p>
        </section>
      </div>
    </div>
  );
}
