import { Bell, Check, Laptop2, LogOut, Moon, Palette, ShieldCheck, Sparkles, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { useAppTheme, type AccentChoice, type ThemeChoice } from "./ThemeProvider";
import { TelegramConfigSettings } from "./TelegramConfigSettings";
import { AccountManager } from "./AccountManager";

const themes = [
  { id: "dark", label: "Black", description: "True black", icon: Moon },
  { id: "midnight", label: "Midnight", description: "Soft dark blue", icon: Sparkles },
  { id: "light", label: "Light", description: "Bright & clear", icon: Sun },
  { id: "system", label: "System", description: "Match device", icon: Laptop2 },
] as const;

const accents = [
  { id: "ocean", label: "Ocean", color: "hsl(198 100% 47%)" },
  { id: "teal", label: "Teal", color: "hsl(174 76% 30%)" },
  { id: "rose", label: "Rose", color: "hsl(342 69% 43%)" },
] as const;

function SectionHeading({ icon: Icon, title, description }: { icon: typeof Palette; title: string; description: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" aria-hidden="true" /></span>
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-base font-semibold">{title}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

export function SettingsPage({ accountId = "", notificationsEnabled, notificationsAvailable = true, notificationsBusy = false, notificationsError, onNotificationsChange, onSignOut, preview = false }: {
  accountId?: string;
  notificationsEnabled: boolean;
  notificationsAvailable?: boolean;
  notificationsBusy?: boolean;
  notificationsError?: string | null;
  onNotificationsChange: (enabled: boolean) => void | Promise<void>;
  onSignOut: () => void;
  preview?: boolean;
}) {
  const { theme, setTheme, accent, setAccent } = useAppTheme();

  return (
    <div className="scrollbar-hide h-full min-h-0 overflow-y-auto bg-background">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-5 py-8 pb-12 sm:px-10 sm:py-10">
        <header className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Your space</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Settings</h1>
          <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">Make Fagram feel like yours. Adjust your appearance and manage this session in one place.</p>
        </header>

        <section className="flex flex-col gap-6 rounded-3xl border border-border bg-card p-5 sm:p-6" aria-labelledby="appearance-heading">
          <div id="appearance-heading"><SectionHeading icon={Palette} title="Appearance" description="Choose the look that feels right to you." /></div>
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3"><h3 className="text-sm font-semibold">Color theme</h3><span className="text-xs text-muted-foreground">Applied instantly</span></div>
            <ToggleGroup type="single" value={theme} onValueChange={(value) => { if (themes.some((item) => item.id === value)) setTheme(value as ThemeChoice); }} aria-label="Color theme" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {themes.map(({ id, label, description, icon: Icon }) => (
                <ToggleGroupItem key={id} value={id} variant="outline" aria-label={`${label}: ${description}`} className={cn("flex h-auto min-h-24 flex-col items-start justify-between gap-3 rounded-2xl p-3 text-left data-[state=on]:border-primary data-[state=on]:bg-primary/10", theme === id && "ring-1 ring-primary")}>
                  <span className="flex w-full items-center justify-between"><Icon className="size-4" aria-hidden="true" />{theme === id && <Check className="size-4 text-primary" aria-hidden="true" />}</span>
                  <span className="flex flex-col gap-1"><span className="text-sm font-semibold">{label}</span><span className="text-xs font-normal text-muted-foreground">{description}</span></span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="flex flex-col gap-3 border-t border-border pt-5">
            <div><h3 className="text-sm font-semibold">Accent color</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Add a little color to buttons and highlights.</p></div>
            <ToggleGroup type="single" value={accent} onValueChange={(value) => { if (accents.some((item) => item.id === value)) setAccent(value as AccentChoice); }} aria-label="Accent color" className="flex flex-wrap justify-start gap-2">
              {accents.map((item) => <ToggleGroupItem key={item.id} value={item.id} variant="outline" className="h-10 gap-2 rounded-full px-4 data-[state=on]:border-primary data-[state=on]:bg-primary/10"><span className="size-3 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />{item.label}{accent === item.id && <Check className="size-3" aria-hidden="true" />}</ToggleGroupItem>)}
            </ToggleGroup>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">Appearance changes last for this session and reset when you reload.</p>
        </section>

        <section className="flex flex-col gap-6 rounded-3xl border border-border bg-card p-5 sm:p-6">
          <SectionHeading icon={Bell} title="Notifications" description={notificationsAvailable ? "Manage browser push alerts for incoming Telegram messages." : "Browser push alerts are not available in the mobile app."} />
          {notificationsAvailable ? (
            <>
              <div className="flex items-center justify-between gap-5 border-t border-border pt-5">
                <div className="flex min-w-0 flex-col gap-1"><p id="desktop-notifications-label" className="text-sm font-semibold">Web Push notifications</p><p id="desktop-notifications-description" className="text-xs leading-relaxed text-muted-foreground">Allow browser notifications to receive alerts while Fagram is in the background. Keep Fagram open; closing it disconnects this Telegram session.</p></div>
                <Switch checked={notificationsEnabled} disabled={notificationsBusy || preview} onCheckedChange={onNotificationsChange} aria-labelledby="desktop-notifications-label" aria-describedby="desktop-notifications-description" />
              </div>
              {notificationsBusy && <p className="text-xs text-muted-foreground" role="status">Updating push notification settings…</p>}
              {notificationsError && <p className="text-xs text-destructive" role="alert">{notificationsError}</p>}
              <p className="text-xs leading-relaxed text-muted-foreground">Notifications are tied to this Telegram account and browser subscription.</p>
            </>
          ) : (
            <p className="border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground">Use Fagram in a supported browser if you want background Web Push alerts for this account.</p>
          )}
        </section>

        {!preview && accountId && <AccountManager currentId={accountId} signedIn />}
        {!preview && accountId && <TelegramConfigSettings accountId={accountId} />}

        <section className="flex flex-col gap-6 rounded-3xl border border-border bg-card p-5 sm:p-6">
          <SectionHeading icon={ShieldCheck} title="Session & security" description={preview ? "Your account controls are available after signing in." : "Manage your Telegram connection on this browser."} />
          <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1"><p className="text-sm font-semibold">{preview ? "Preview mode" : "Telegram session"}</p><p className="max-w-md text-xs leading-relaxed text-muted-foreground">{preview ? "This preview is not connected to a Telegram account." : "Signing out disconnects Fagram on this browser. It will not delete your Telegram account."}</p></div>
            {!preview && <Button type="button" variant="outline" onClick={onSignOut}><LogOut aria-hidden="true" /> Sign out</Button>}
          </div>
        </section>
      </div>
    </div>
  );
}
