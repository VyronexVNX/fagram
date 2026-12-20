import { useState } from "react";
import { Check, ChevronRight, Copy, ExternalLink, Palette, ShieldCheck } from "lucide-react";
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
  onOpenSettings?: () => void;
};

const rowIconClassName =
  "flex size-9 shrink-0 items-center justify-center rounded-full border border-border text-foreground";

export function ProfilePage({
  user,
  preview = false,
  loading = false,
  error = false,
  onSetEmojiStatus,
  onSetProfileEmoji,
  onOpenSettings,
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
    } catch {
      toast.error("Could not copy the Telegram ID.");
    }
  }

  return (
    <div className="scrollbar-hide h-full min-h-0 overflow-y-auto bg-background">
      <div className="mx-auto flex w-full max-w-2xl flex-col px-5 pb-14 pt-8 sm:px-10">
        <header className="flex flex-col items-center gap-3 text-center">
          <span className="rounded-full border border-foreground/50 p-1">
            <Avatar className="size-24">
              <AvatarImage src={user.photoUrl} alt={`${displayName} profile photo`} />
              <AvatarFallback className="bg-secondary text-3xl font-semibold text-secondary-foreground">{initials}</AvatarFallback>
            </Avatar>
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-display text-2xl font-semibold tracking-tight">{displayName}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{username ? `@${username}` : "No public username"}</p>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            {preview ? "A sample of your Telegram profile, right here in Fagram." : "Fagram · Telegram account"}
          </p>
          {(user.verified || user.premium || user.bot) && (
            <div className="flex flex-wrap justify-center gap-2">
              {user.verified && <Badge variant="secondary">Verified</Badge>}
              {user.premium && <Badge variant="secondary">Telegram Premium</Badge>}
              {user.bot && <Badge variant="secondary">Bot</Badge>}
            </div>
          )}
          {username && (
            <Button asChild variant="outline" size="sm" className="mt-1 rounded-full">
              <a href={`https://t.me/${encodeURIComponent(username)}`} target="_blank" rel="noopener noreferrer">
                View on Telegram <ExternalLink aria-hidden="true" />
              </a>
            </Button>
          )}
        </header>

        {!preview && (
          <section className="mt-9 border-t border-border" aria-labelledby="emoji-appearance-heading">
            <div className="flex items-center gap-3 py-4">
              <span className={rowIconClassName}>
                <Palette className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="emoji-appearance-heading" className="text-sm font-semibold">
                  Emoji appearance
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Set an emoji status or emoji profile photo.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border py-4">
              <TelegramMediaPicker mode="status" onSetEmojiStatus={onSetEmojiStatus} />
              <TelegramMediaPicker mode="profile" onSetProfileEmoji={onSetProfileEmoji} />
            </div>
          </section>
        )}

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex w-full items-center gap-3 border-t border-border py-4 text-left transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className={rowIconClassName}>
              <ShieldCheck className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Appearance &amp; Pure Dark Theme</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">Theme, notifications and session</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        )}

        <section className="mt-9 border-t border-border" aria-labelledby="account-details-heading">
          <div className="flex items-center gap-3 py-4">
            <span className={rowIconClassName}>
              <ShieldCheck className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="account-details-heading" className="text-sm font-semibold">
                Account details
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Managed through your Telegram account</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={copyUserId}
              disabled={!userId}
              aria-label="Copy Telegram ID"
              className="rounded-full text-muted-foreground hover:text-foreground"
            >
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            </Button>
          </div>
          {loading && <p role="status" className="pb-3 text-sm text-muted-foreground">Loading your profile details…</p>}
          {error && <p role="status" className="pb-3 text-sm text-muted-foreground">Some profile details could not be loaded. Try again later.</p>}
          <ProfileDetails profile={user} preview={preview} self />
          <p className="border-t border-border py-4 text-xs leading-relaxed text-muted-foreground">
            Details depend on what Telegram makes available. Personal details remain managed in Telegram; use Emoji appearance above for category-based status and profile-photo choices.
          </p>
        </section>
      </div>
    </div>
  );
}
