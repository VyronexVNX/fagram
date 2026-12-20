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
import { cn } from "@/lib/utils";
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
    <button
      type="button"
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      title={compact ? undefined : item.label}
      onClick={onClick}
      className={cn(
        "flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        compact
          ? cn(
              "min-w-0 flex-1 flex-col gap-1 px-0.5 py-2.5 text-[9px] font-medium leading-none",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )
          : cn(
              "size-11 rounded-xl",
              active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            ),
      )}
    >
      <FontAwesomeIcon icon={Icon} aria-hidden="true" className={compact ? "size-[18px]" : "size-4"} />
      {compact ? <span className="max-w-full truncate">{item.label}</span> : <span className="sr-only">{item.label}</span>}
    </button>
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
      <button
        type="button"
        aria-label="Open chats"
        onClick={() => onSectionChange("messages")}
        className="flex size-11 items-center justify-center rounded-xl border border-border text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <FontAwesomeIcon icon={faMessage} aria-hidden="true" className="size-4" />
      </button>
      <nav className="mt-6 flex flex-1 flex-col items-center gap-1.5" aria-label="Main navigation">
        {items.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            active={activeSection === item.id}
            onClick={() => onSectionChange(item.id)}
          />
        ))}
      </nav>
      <button
        type="button"
        className="rounded-full p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Open profile"
        aria-current={activeSection === "profile" ? "page" : undefined}
        title="Profile"
        onClick={() => onSectionChange("profile")}
      >
        <Avatar className={cn("size-9 border", activeSection === "profile" ? "border-foreground" : "border-border")}>
          <AvatarImage src={user?.photoUrl} alt="" />
          <AvatarFallback className="bg-secondary text-xs font-semibold text-secondary-foreground">
            {userInitials(user)}
          </AvatarFallback>
        </Avatar>
      </button>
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

  return (
    <nav
      className="shrink-0 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      aria-label="Main navigation"
    >
      <div className="flex items-stretch gap-0.5 px-1">
        {items.map((item) => (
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
