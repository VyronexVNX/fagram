import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleDot,
  faCompass,
  faMessage,
  faPhone,
  faSliders,
  faUser,
  faWallet,
  faWandMagicSparkles,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { isNativeApp } from "@/lib/api";

export type AppSection = "messages" | "stories" | "calls" | "ai" | "wallet" | "browser" | "profile" | "settings";

type NavigationItem = {
  id: AppSection;
  label: string;
  icon: IconDefinition;
};

const navigationItems: NavigationItem[] = [
  { id: "messages", label: "Chats", icon: faMessage },
  { id: "stories", label: "Status", icon: faCircleDot },
  { id: "calls", label: "Calls", icon: faPhone },
  { id: "ai", label: "AI", icon: faWandMagicSparkles },
  { id: "wallet", label: "Wallet", icon: faWallet },
  { id: "browser", label: "Browser", icon: faCompass },
  { id: "profile", label: "Profile", icon: faUser },
  { id: "settings", label: "Settings", icon: faSliders },
];

function visibleNavigationItems(includePreviewFeatures: boolean) {
  return navigationItems.filter((item) => {
    if (item.id === "calls" && !includePreviewFeatures) return false;
    if (item.id === "wallet" && isNativeApp()) return false;
    return true;
  });
}

function userInitials(user?: { firstName?: string; lastName?: string; username?: string } | null) {
  const initials = `${user?.firstName?.[0] || ""}${user?.lastName?.[0] || ""}`;
  return initials.toUpperCase() || user?.username?.[0]?.toUpperCase() || "F";
}

function NavButton({
  item,
  active,
  onClick,
  compact = false,
}: {
  item: NavigationItem;
  active: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  const Icon = item.icon;

  return (
    <Button
      type="button"
      variant={active ? "secondary" : "ghost"}
      size={compact ? "sm" : "icon"}
      className={compact ? "min-h-12 h-auto min-w-0 flex-1 flex-col gap-1 rounded-xl px-1 py-2 text-[10px]" : "relative"}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      title={compact ? undefined : item.label}
      onClick={onClick}
    >
      <FontAwesomeIcon icon={Icon} aria-hidden="true" className="size-4" />
      {compact ? <span className="truncate leading-none">{item.label}</span> : <span className="sr-only">{item.label}</span>}
    </Button>
  );
}

export function NavigationRail({
  activeSection,
  onSectionChange,
  user,
  includePreviewFeatures = false,
}: {
  activeSection: AppSection;
  onSectionChange: (section: AppSection) => void;
  user?: { firstName?: string; lastName?: string; username?: string; photoUrl?: string } | null;
  includePreviewFeatures?: boolean;
}) {
  const items = visibleNavigationItems(includePreviewFeatures);

  return (
    <aside className="hidden h-full w-[68px] shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar px-2 py-3 text-sidebar-foreground md:flex">
      <Button
        type="button"
        variant="default"
        size="icon"
        className="rounded-2xl shadow-sm"
        aria-label="Open chats"
        onClick={() => onSectionChange("messages")}
      >
        <FontAwesomeIcon icon={faMessage} aria-hidden="true" className="size-4" />
      </Button>
      <nav className="mt-6 flex flex-1 flex-col items-center gap-2" aria-label="Main navigation">
        {items.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            active={activeSection === item.id}
            onClick={() => onSectionChange(item.id)}
          />
        ))}
      </nav>
      <Button
        type="button"
        variant={activeSection === "profile" ? "secondary" : "ghost"}
        size="icon"
        className="rounded-full p-0"
        aria-label="Open profile"
        aria-current={activeSection === "profile" ? "page" : undefined}
        title="Profile"
        onClick={() => onSectionChange("profile")}
      >
        <Avatar className="size-9">
          <AvatarImage src={user?.photoUrl} alt="" />
          <AvatarFallback className="bg-primary/10 font-semibold text-primary">
            {userInitials(user)}
          </AvatarFallback>
        </Avatar>
      </Button>
    </aside>
  );
}

export function MobileNavigation({
  activeSection,
  onSectionChange,
  includePreviewFeatures = false,
}: {
  activeSection: AppSection | null;
  onSectionChange: (section: AppSection) => void;
  includePreviewFeatures?: boolean;
}) {
  const items = visibleNavigationItems(includePreviewFeatures);
  const primaryItems = items.filter((item) => item.id !== "messages" && item.id !== "stories" && item.id !== "ai");
  const secondaryItems = items.filter((item) => item.id === "messages" || item.id === "stories" || item.id === "ai");

  return (
    <nav
      className="shrink-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] pt-1 md:hidden"
      aria-label="Main navigation"
    >
      <div className="flex gap-1 px-1">
        {primaryItems.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            active={activeSection === item.id}
            compact
            onClick={() => onSectionChange(item.id)}
          />
        ))}
      </div>
      <div className="mt-1 flex gap-1 border-t border-border/70 px-1 pt-1">
        {secondaryItems.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            active={activeSection === item.id}
            compact
            onClick={() => onSectionChange(item.id)}
          />
        ))}
      </div>
    </nav>
  );
}
