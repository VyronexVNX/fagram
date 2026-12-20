import { useState } from "react";
import {
  CircleDot,
  Globe2,
  LayoutGrid,
  LockKeyhole,
  MessageSquare,
  Moon,
  Phone,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { FagramLogo } from "@/components/FagramLogo";
import { AiAssistantPage } from "@/components/app/AiAssistantPage";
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

type PreviewFeature = {
  section: AppSection;
  label: string;
  description: string;
  icon: LucideIcon;
};

const mobilePreviewFeatures: PreviewFeature[] = [
  {
    section: "calls",
    label: "Voice & video calls",
    description: "Try the simulated phone and video call controls.",
    icon: Phone,
  },
  {
    section: "ai",
    label: "AI assistant",
    description: "Explore private tools for drafting and refining text.",
    icon: Sparkles,
  },
  {
    section: "profile",
    label: "User profile",
    description: "See a sample profile and account details.",
    icon: UserRound,
  },
  {
    section: "settings",
    label: "Settings",
    description: "Explore appearance and notification controls.",
    icon: Settings2,
  },
  {
    section: "wallet",
    label: "Wallet",
    description: "Preview the wallet interface; actions stay disabled.",
    icon: Wallet,
  },
  {
    section: "browser",
    label: "Browser",
    description: "Explore the in-app browser preview.",
    icon: Globe2,
  },
];

function MobileFeatureOverview({ onOpen }: { onOpen: (section: AppSection) => void }) {
  return (
    <div className="h-full min-h-0 overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium uppercase tracking-wide text-primary">Explore Fagram</p>
          <h1 className="text-xl font-semibold tracking-tight">Preview the latest features</h1>
          <p className="text-sm text-muted-foreground">Choose an area to explore on your phone.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {mobilePreviewFeatures.map((feature) => {
            const Icon = feature.icon;

            return (
              <Button
                key={feature.section}
                type="button"
                variant="outline"
                aria-label={`Open ${feature.label} preview`}
                className="h-auto min-h-28 w-full flex-col items-start justify-start gap-2 whitespace-normal rounded-2xl px-3 py-3 text-left"
                onClick={() => onOpen(feature.section)}
              >
                <span className="flex w-full items-center gap-2">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold leading-tight">{feature.label}</span>
                </span>
                <span className="line-clamp-2 w-full text-left text-xs leading-relaxed text-muted-foreground">
                  {feature.description}
                </span>
                <span className="w-full text-left text-[11px] font-medium text-primary">Open preview</span>
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function PreviewPage() {
  const [activeSection, setActiveSection] = useState<AppSection>("calls");
  const [showMobileOverview, setShowMobileOverview] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [activeCall, setActiveCall] = useState<{ contact: DialogItem; mode: CallMode } | null>(null);
  const { resolvedTheme, setTheme } = useAppTheme();
  const nextTheme = resolvedTheme === "dark" ? "light" : "dark";

  function changeSection(section: AppSection) {
    setActiveSection(section);
    setShowMobileOverview(false);
  }

  function renderSection() {
    switch (activeSection) {
      case "ai":
        return <AiAssistantPage preview />;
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
      <NavigationRail activeSection={activeSection} onSectionChange={changeSection} user={{ firstName: "Alex", lastName: "Morgan" }} includePreviewFeatures />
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
            {!showMobileOverview && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-label="Show all feature previews"
                title="Show all feature previews"
                onClick={() => setShowMobileOverview(true)}
              >
                <LayoutGrid aria-hidden="true" />
              </Button>
            )}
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
        <main className="min-h-0 flex-1">
          <div className={showMobileOverview ? "hidden h-full md:block" : "h-full"}>
            {renderSection()}
          </div>
          {showMobileOverview && (
            <div className="h-full md:hidden">
              <MobileFeatureOverview onOpen={changeSection} />
            </div>
          )}
        </main>
        <MobileNavigation
          activeSection={showMobileOverview ? null : activeSection}
          onSectionChange={changeSection}
          includePreviewFeatures
        />
      </div>
      {activeCall && <CallOverlay contact={activeCall.contact} mode={activeCall.mode} onEnd={() => setActiveCall(null)} />}
    </div>
  );
}
