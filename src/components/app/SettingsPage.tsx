import { Bell, Laptop2, LogOut, Moon, Palette, ShieldCheck, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAppTheme, type ThemeChoice } from "./ThemeProvider";

export function SettingsPage({
  notificationsEnabled,
  onNotificationsChange,
  onSignOut,
  preview = false,
}: {
  notificationsEnabled: boolean;
  onNotificationsChange: (enabled: boolean) => void;
  onSignOut: () => void;
  preview?: boolean;
}) {
  const { theme, setTheme } = useAppTheme();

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
              Session and security
            </CardTitle>
            <CardDescription>
              {preview ? "Account security controls appear after Telegram sign-in." : "Your Telegram session is held in a secure, HttpOnly cookie."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {preview ? (
              <div className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">
                This preview is not connected to Telegram. Session details and sign-out controls are unavailable here.
              </div>
            ) : (
              <>
                <div className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">
                  Fagram does not store your Telegram password. Signing out ends this Fagram session and does not delete your Telegram account.
                </div>
                <Separator />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Sign out of Fagram</p>
                    <p className="mt-1 text-xs text-muted-foreground">Disconnect this browser session from Telegram.</p>
                  </div>
                  <Button type="button" variant="outline" onClick={onSignOut}>
                    <LogOut aria-hidden="true" />
                    Sign out
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
