import { useState } from "react";
import { Bell, Laptop2, LoaderCircle, LogOut, Moon, Palette, RefreshCw, ShieldCheck, Sun } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import type { ConnectionState } from "@/lib/telegram/client";
import { useAppTheme, type ThemeChoice } from "./ThemeProvider";

type TelegramAccount = {
  id?: string | number;
  firstName?: string;
  lastName?: string;
  username?: string;
};

type SessionActionResult = { success: boolean; error?: string };

export function SettingsPage({
  notificationsEnabled,
  onNotificationsChange,
  onSignOut,
  preview = false,
  account,
  connection = "disconnected",
  onRefresh,
}: {
  notificationsEnabled: boolean;
  onNotificationsChange: (enabled: boolean) => void;
  onSignOut: () => Promise<SessionActionResult> | void;
  preview?: boolean;
  account?: TelegramAccount | null;
  connection?: ConnectionState;
  onRefresh?: () => Promise<SessionActionResult>;
}) {
  const { theme, setTheme } = useAppTheme();
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false);
  const displayName = [account?.firstName, account?.lastName].filter(Boolean).join(" ") || account?.username || "Telegram account";
  const connectionLabel: Record<ConnectionState, string> = {
    connecting: "Connecting",
    connected: "Connected",
    reconnecting: "Reconnecting",
    disconnected: "Disconnected",
    error: "Connection issue",
  };

  async function refreshSession() {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      const result = await onRefresh();
      if (result.success) toast.success("Telegram session verified.");
      else toast.error(result.error || "Could not verify the Telegram session.");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not verify the Telegram session.");
    } finally {
      setRefreshing(false);
    }
  }

  async function signOutSession() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const result = await onSignOut();
      if (result && !result.success) {
        toast.error(result.error || "Could not sign out of Telegram.");
        return;
      }
      toast.success("Signed out of Telegram.");
      setSignOutDialogOpen(false);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not sign out of Telegram.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="scrollbar-hide h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 pb-8 sm:p-8">
        <header>
          <p className="text-sm font-medium text-primary">Preferences</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Settings</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {preview ? "Try the appearance and notification controls in this local preview." : "Tune the Fagram experience on this device."}
          </p>
        </header>

        <Card className="rounded-3xl border-border/70 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Palette aria-hidden="true" />
              Appearance
            </CardTitle>
            <CardDescription>Choose a light, dark, or system-matched interface.</CardDescription>
          </CardHeader>
          <CardContent>
            <ToggleGroup
              type="single"
              value={theme}
              onValueChange={(value) => {
                if (value === "system" || value === "light" || value === "dark") setTheme(value as ThemeChoice);
              }}
              aria-label="Color theme"
              className="grid w-full grid-cols-3 gap-2"
            >
              <ToggleGroupItem value="system" variant="outline" className="h-11 gap-2 rounded-xl">
                <Laptop2 aria-hidden="true" />
                <span>System</span>
              </ToggleGroupItem>
              <ToggleGroupItem value="light" variant="outline" className="h-11 gap-2 rounded-xl">
                <Sun aria-hidden="true" />
                <span>Light</span>
              </ToggleGroupItem>
              <ToggleGroupItem value="dark" variant="outline" className="h-11 gap-2 rounded-xl">
                <Moon aria-hidden="true" />
                <span>Dark</span>
              </ToggleGroupItem>
            </ToggleGroup>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border/70 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell aria-hidden="true" />
              Notifications
            </CardTitle>
            <CardDescription>Control desktop alerts for incoming Telegram messages.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-5">
              <div className="min-w-0">
                <p id="desktop-notifications-label" className="text-sm font-medium">Desktop notifications</p>
                <p id="desktop-notifications-description" className="mt-1 text-xs text-muted-foreground">
                  Alerts appear when Fagram is in the background or another chat is open.
                </p>
              </div>
              <Switch
                checked={notificationsEnabled}
                onCheckedChange={onNotificationsChange}
                aria-labelledby="desktop-notifications-label"
                aria-describedby="desktop-notifications-description"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border/70 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck aria-hidden="true" />
              Telegram account session
            </CardTitle>
            <CardDescription>
              {preview ? "Account security controls appear after Telegram sign-in." : "Manage the Telegram account connected in this browser."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {preview ? (
              <div className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">
                This preview is not connected to Telegram. Session details and sign-out controls are unavailable here.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-muted/50 p-4">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary" aria-hidden="true">
                    {(account?.firstName?.[0] || account?.username?.[0] || "T").toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{displayName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {account?.username ? `@${account.username.replace(/^@/, "")}` : "No public username"}
                    </p>
                  </div>
                  <Badge variant="secondary" className="shrink-0">Telegram</Badge>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">Live connection</p>
                    <p className="mt-1 text-xs text-muted-foreground">Telegram message updates for this account.</p>
                  </div>
                  <Badge
                    variant={connection === "error" ? "destructive" : "outline"}
                    className={connection === "connected" ? "border-primary/30 text-primary" : "shrink-0"}
                  >
                    {connectionLabel[connection]}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">Telegram ID</p>
                    <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{account?.id || "Unavailable"}</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={refreshSession} disabled={!onRefresh || refreshing}>
                    {refreshing ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
                    Verify session
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Your Telegram password is not stored in Fagram. Signing out disconnects this browser only; it does not delete your Telegram account.
                </p>
                <Separator />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">End this session</p>
                    <p className="mt-1 text-xs text-muted-foreground">Sign out of Telegram on this browser.</p>
                  </div>
                  <AlertDialog open={signOutDialogOpen} onOpenChange={setSignOutDialogOpen}>
                    <AlertDialogTrigger asChild>
                      <Button type="button" variant="destructive" disabled={signingOut}>
                        <LogOut aria-hidden="true" />
                        Sign out
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Sign out of Telegram?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This ends the Telegram session in this browser. Your Telegram account and other devices will not be affected.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={signingOut}>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={(event) => { event.preventDefault(); void signOutSession(); }} disabled={signingOut}>
                          {signingOut ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LogOut aria-hidden="true" />}
                          Sign out of this session
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
