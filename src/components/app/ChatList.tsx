import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Plus, Search, SlidersHorizontal } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FagramLogo } from "@/components/FagramLogo";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { DialogItem } from "@/lib/telegram/dialogs";

function formatTime(date: Date | null) {
  if (!date) return "";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function avatarInitial(name: string) {
  return name.replace(/^@/, "").trim().charAt(0).toUpperCase() || "F";
}

export function ChatList({
  dialogs,
  loading,
  selectedId,
  onSelect,
  user,
  error,
  onRetry,
  onOpenStories,
}: {
  dialogs: DialogItem[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  user?: { firstName?: string; lastName?: string; username?: string } | null;
  error?: string | null;
  onRetry?: () => void;
  onOpenStories?: () => void;
}) {
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const filtered = useMemo(
    () =>
      dialogs.filter((dialog) => {
        if (unreadOnly && dialog.unreadCount <= 0) return false;
        return dialog.name.toLowerCase().includes(search.toLowerCase());
      }),
    [dialogs, search, unreadOnly],
  );

  const storyDialogs = useMemo(() => dialogs.slice(0, 8), [dialogs]);

  return (
    <section className="flex h-full min-h-0 flex-col border-r border-border bg-background" aria-label="Conversations">
      <header className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
        <h1 className="flex items-start gap-0.5">
          <span aria-hidden="true" className="inline-flex">
            <FagramLogo size="sm" />
          </span>
          <span className="pt-0.5 text-[10px] font-semibold leading-none text-muted-foreground" aria-hidden="true">
            ®
          </span>
          <span className="sr-only">Fagram — Telegram conversations{user?.firstName ? ` for ${user.firstName}` : ""}</span>
        </h1>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label={searchOpen ? "Close search" : "Search chats"}
            title={searchOpen ? "Close search" : "Search chats"}
            aria-expanded={searchOpen}
            aria-pressed={searchOpen}
            onClick={() => {
              setSearchOpen((open) => !open);
              if (searchOpen) setSearch("");
            }}
            className={cn(
              "rounded-full p-2 transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              searchOpen ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Search className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Show unread chats only"
            title={unreadOnly ? "Showing unread chats only" : "Show unread chats only"}
            aria-pressed={unreadOnly}
            onClick={() => setUnreadOnly((current) => !current)}
            className={cn(
              "rounded-full p-2 transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              unreadOnly ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <SlidersHorizontal className="size-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {searchOpen && (
        <div className="px-4 pb-3">
          <label className="sr-only" htmlFor="chat-search">
            Search conversations
          </label>
          <Input
            ref={searchInputRef}
            id="chat-search"
            placeholder="Search chats"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-11 rounded-xl border-border bg-secondary/60 px-4 text-sm focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
      )}

      <div className="scrollbar-hide flex shrink-0 gap-4 overflow-x-auto border-b border-border/70 px-4 pb-4 pt-1">
        <button
          type="button"
          onClick={onOpenStories}
          disabled={!onOpenStories}
          className="flex w-16 shrink-0 flex-col items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
        >
          <span className="flex size-14 items-center justify-center rounded-full border border-dashed border-foreground/50 text-foreground">
            <Plus className="size-5" aria-hidden="true" />
          </span>
          <span className="w-full truncate text-center text-[11px] text-muted-foreground">Stories</span>
        </button>
        {storyDialogs.map((dialog) => (
          <button
            key={dialog.id}
            type="button"
            onClick={() => onSelect(dialog.id)}
            aria-label={`Open chat with ${dialog.name}`}
            className="flex w-16 shrink-0 flex-col items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={cn(
                "flex size-14 items-center justify-center rounded-full border p-0.5",
                dialog.isOnline ? "border-foreground" : "border-border",
              )}
            >
              <Avatar className="size-full">
                <AvatarImage src={dialog.avatarUrl} alt="" />
                <AvatarFallback className="bg-secondary text-sm font-semibold text-secondary-foreground">
                  {avatarInitial(dialog.name)}
                </AvatarFallback>
              </Avatar>
            </span>
            <span className="w-full truncate text-center text-[11px] text-muted-foreground">{dialog.name}</span>
          </button>
        ))}
      </div>

      <div className="scrollbar-hide min-h-0 flex-1 overflow-y-auto pb-3">
        {error && (
          <div className="m-3 flex flex-col items-start gap-3 rounded-xl border border-destructive/40 p-3" role="alert">
            <p className="text-sm text-destructive">{error}</p>
            {onRetry && (
              <Button type="button" size="sm" variant="outline" onClick={onRetry}>
                Retry loading chats
              </Button>
            )}
          </div>
        )}
        {loading && dialogs.length === 0 ? (
          <div className="flex justify-center py-10" role="status" aria-label="Loading conversations">
            <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
          </div>
        ) : filtered.length === 0 && !error ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm font-medium">{search ? "No chats found" : unreadOnly ? "No unread chats" : "No conversations yet"}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {search
                ? "Try a different name."
                : unreadOnly
                  ? "You're all caught up."
                  : "Your Telegram conversations will appear here."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/70" aria-label="Chat list">
            {filtered.map((chat) => {
              const selected = chat.id === selectedId;
              const name = chat.name || "Telegram contact";
              return (
                <li key={chat.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(chat.id)}
                    aria-pressed={selected}
                    className={cn(
                      "flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      selected ? "bg-secondary" : "hover:bg-muted/70",
                    )}
                  >
                    <span className="relative shrink-0">
                      <Avatar className="size-12">
                        <AvatarImage src={chat.avatarUrl} alt="" />
                        <AvatarFallback className="bg-secondary text-base font-semibold text-secondary-foreground">
                          {avatarInitial(name)}
                        </AvatarFallback>
                      </Avatar>
                      {chat.isOnline && (
                        <span
                          className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-background bg-fagram-online"
                          aria-label="Online"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[15px] font-semibold leading-tight text-foreground">{name}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{formatTime(chat.lastMessageDate)}</span>
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] leading-snug text-muted-foreground">
                          {chat.lastMessage || "Start a conversation"}
                        </span>
                        {chat.unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-none text-primary-foreground">
                            {chat.unreadCount > 99 ? "99+" : chat.unreadCount}
                            <span className="sr-only"> unread messages</span>
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
