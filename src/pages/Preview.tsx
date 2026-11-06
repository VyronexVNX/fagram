import { useState } from "react";
import { CircleDot, LockKeyhole, MessageSquare, Moon, ShieldCheck, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { FagramLogo } from "@/components/FagramLogo";
import { BrowserPage } from "@/components/app/BrowserPage";
import { CallOverlay } from "@/components/app/CallOverlay";
import { CallsPage, type CallMode } from "@/components/app/CallsPage";
import { MobileNavigation, NavigationRail, type AppSection } from "@/components/app/Navigation";
import { ProfilePage } from "@/components/app/ProfilePage";
import { SettingsPage } from "@/components/app/SettingsPage";
import { WalletPage } from "@/components/app/WalletPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAppTheme } from "@/components/app/ThemeProvider";
import type { DialogItem } from "@/lib/telegram/dialogs";

const previewContact: DialogItem = {
  id: "preview-contact",
  peer: { type: "user", id: "preview-contact" },
  name: "Maya Chen",
  lastMessage: "",
  lastMessageDate: null,
  unreadCount: 0,
  isOnline: true,
  isUser: true,
  isGroup: false,
  isChannel: false,
  isPinned: false,
  isMuted: false,
};

function PrivateSectionNotice({ section }: { section: "messages" | "stories" }) {
  const isMessages = section === "messages";
  const Icon = isMessages ? MessageSquare : CircleDot;

  return (
    <div className="flex h-full min-h-0 items-center justify-center overflow-y-auto p-4 sm:p-8">
      <Card className="w-full max-w-xl rounded-3xl border-border/70 shadow-sm">
        <CardHeader>
          <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Icon aria-hidden="true" />
          </div>
          <CardTitle>{isMessages ? "Your chats stay private" : "Stories from your contacts"}</CardTitle>
          <CardDescription>
            {isMessages
              ? "The preview never reads or displays Telegram messages. Sign in to see your chats."
              : "Stories are loaded from your signed-in Telegram account and are not included in this sample preview."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/">Sign in with Telegram</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PreviewPage() {
  const [activeSection, setActiveSection] = useState<AppSection>("calls");
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [activeCall, setActiveCall] = useState<{ contact: DialogItem; mode: CallMode } | null>(null);
  const { resolvedTheme, setTheme } = useAppTheme();
  const nextTheme = resolvedTheme === "dark" ? "light" : "dark";

  function changeSection(section: AppSection) {
    setActiveSection(section);
  }

  function renderSection() {
    switch (activeSection) {
      case "calls":
        return <CallsPage dialogs={[previewContact]} onStartCall={(contact, mode) => setActiveCall({ contact, mode })} />;
      case "wallet":
        return <WalletPage preview />;
      case "browser":
        return <BrowserPage />;
      case "profile":
        return <ProfilePage user={{ firstName: "Alex", lastName: "Morgan" }} preview />;
      case "settings":
        return (
          <SettingsPage
            notificationsEnabled={notificationsEnabled}
            onNotificationsChange={setNotificationsEnabled}
            onSignOut={() => undefined}
            preview
          />
        );
      case "stories":
        return <PrivateSectionNotice section="stories" />;
      case "messages":
      default:
        return <PrivateSectionNotice section="messages" />;
    }
  }

  return (
    <div className="flex h-dvh min-h-0 w-full overflow-hidden bg-background text-foreground">
      <NavigationRail activeSection={activeSection} onSectionChange={changeSection} user={{ firstName: "Alex", lastName: "Morgan" }} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-3 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <FagramLogo size="sm" className="hidden sm:inline-flex" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Fagram app preview</p>
              <p className="hidden text-xs text-muted-foreground sm:block">Explore the interface without connecting an account</p>
            </div>
            <Badge variant="secondary" className="shrink-0">Demo</Badge>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Switch to ${nextTheme} theme`}
              title={`Switch to ${nextTheme} theme`}
              aria-pressed={resolvedTheme === "dark"}
              onClick={() => setTheme(nextTheme)}
            >
              {resolvedTheme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/">Sign in</Link>
            </Button>
          </div>
        </header>
        <div className="flex shrink-0 items-start gap-2 border-b border-border bg-muted/30 px-4 py-2 text-xs text-muted-foreground sm:px-6">
          <ShieldCheck className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <p>
            <span className="font-medium text-foreground">Preview only.</span> Calls are simulated, profile and wallet values are illustrative, and wallet actions are disabled. No Telegram data, camera, or microphone is accessed.
          </p>
        </div>
        <main className="min-h-0 flex-1">{renderSection()}</main>
        <MobileNavigation activeSection={activeSection} onSectionChange={changeSection} />
      </div>
      {activeCall && <CallOverlay contact={activeCall.contact} mode={activeCall.mode} onEnd={() => setActiveCall(null)} />}
    </div>
  );
}
