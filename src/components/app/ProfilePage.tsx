import { useState } from "react";
import { Check, Copy, ExternalLink, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

type ProfileUser = {
  id?: string | number;
  firstName?: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
};

function initialsFor(user: ProfileUser) {
  const initials = `${user.firstName?.[0] || ""}${user.lastName?.[0] || ""}`;
  return initials.toUpperCase() || user.username?.[0]?.toUpperCase() || "U";
}

export function ProfilePage({ user, preview = false }: { user: ProfileUser; preview?: boolean }) {
  const [copied, setCopied] = useState(false);
  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || "Telegram user";
  const username = preview ? undefined : user.username?.replace(/^@/, "");
  const userId = preview ? "" : String(user.id || "");

  async function copyUserId() {
    if (!userId || !navigator.clipboard) {
      toast.error("Copy is not available in this browser.");
      return;
    }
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
    <div className="scrollbar-hide h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 pb-8 sm:p-8">
        <header>
          <p className="text-sm font-medium text-primary">Account</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Your profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {preview ? "Sample profile layout. Sign in with Telegram to view your account details." : "The account connected to your Telegram session."}
          </p>
        </header>

        <Card className="overflow-hidden rounded-3xl border-border/70 shadow-sm">
          <CardHeader className="flex-row items-center gap-4 pb-5">
            <Avatar className="size-16 ring-4 ring-primary/10">
              <AvatarImage src={user.photoUrl} alt={`${displayName} profile`} />
              <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary">
                {initialsFor(user)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <CardTitle className="truncate text-xl">{displayName}</CardTitle>
              <CardDescription className="mt-1 truncate">{username ? `@${username}` : "No public username"}</CardDescription>
              <Badge variant={preview ? "secondary" : "outline"} className="mt-3 gap-1.5 border-primary/20 text-primary">
                {preview ? <UserRound aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}
                {preview ? "Sample profile" : "Telegram connected"}
              </Badge>
            </div>
          </CardHeader>
          <Separator />
          <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
            <div className="rounded-2xl bg-muted/50 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Telegram ID</p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <code className="truncate text-sm font-medium">{preview ? "Preview only" : userId || "Unavailable"}</code>
                <Button type="button" variant="ghost" size="icon" onClick={copyUserId} disabled={!userId} aria-label="Copy Telegram ID">
                  {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                </Button>
              </div>
            </div>
            <div className="rounded-2xl bg-muted/50 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Profile link</p>
              {preview ? (
                <p className="mt-2 text-sm text-muted-foreground">Profile links are shown after Telegram sign-in.</p>
              ) : username ? (
                <Button asChild variant="link" className="mt-2 h-auto px-0 py-0">
                  <a href={`https://t.me/${encodeURIComponent(username)}`} target="_blank" rel="noopener noreferrer">
                    Open Telegram profile
                    <ExternalLink aria-hidden="true" />
                  </a>
                </Button>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Add a username in Telegram to create a public profile link.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border/70 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserRound aria-hidden="true" />
              Profile details
            </CardTitle>
            <CardDescription>{preview ? "Example details shown for layout preview only." : "Profile name and username are managed by Telegram."}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">First name</span>
              <span className="truncate font-medium">{user.firstName || "Not set"}</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Last name</span>
              <span className="truncate font-medium">{user.lastName || "Not set"}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
