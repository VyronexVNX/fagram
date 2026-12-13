import { useMemo, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FagramLogo } from "@/components/FagramLogo";
import { Input } from "@/components/ui/input";
import type { DialogItem } from "@/lib/telegram/dialogs";

function formatTime(date: Date | null) {
  if (!date) return "";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function ChatList({
  dialogs,
  loading,
  selectedId,
  onSelect,
  user,
  error,
  onRetry,
}: {
  dialogs: DialogItem[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  user?: { firstName?: string; lastName?: string; username?: string } | null;
  error?: string | null;
  onRetry?: () => void;
}) {
  const [search, setSearch] = useState("");
  const filtered = useMemo(
    () => dialogs.filter((dialog) => dialog.name.toLowerCase().includes(search.toLowerCase())),
    [dialogs, search],
  );

  return (
    <section className="flex h-full min-h-0 flex-col border-r border-border bg-card" aria-label="Conversations">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <FagramLogo size="sm" className="h-6 w-[72px]" />
          <p className="truncate text-xs text-muted-foreground">
            {user?.firstName || user?.username || "Your messages"}
          </p>
        </div>
        <span className="sr-only">Telegram conversations</span>
      </header>

      <div className="px-3 py-3">
        <label className="sr-only" htmlFor="chat-search">Search conversations</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id="chat-search"
            placeholder="Search chats"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-10 border-0 bg-muted/60 pl-9 focus-visible:ring-1 focus-visible:ring-primary"
          />
        </div>
      </div>

      <div className="scrollbar-hide min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {error && (
          <div className="m-2 flex flex-col items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3" role="alert">
            <p className="text-sm text-destructive">{error}</p>
            {onRetry && <Button type="button" size="sm" variant="outline" onClick={onRetry}>Retry loading chats</Button>}
          </div>
        )}
        {loading && dialogs.length === 0 ? (
          <div className="flex justify-center py-10" role="status" aria-label="Loading conversations">
            <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
          </div>
        ) : filtered.length === 0 && !error ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm font-medium">{search ? "No chats found" : "No conversations yet"}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {search ? "Try a different name." : "Your Telegram conversations will appear here."}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-1" aria-label="Chat list">
            {filtered.map((chat) => {
              const selected = chat.id === selectedId;
              const name = chat.name || "Telegram contact";
              return (
                <li key={chat.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(chat.id)}
                    aria-pressed={selected}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors ${selected ? "bg-primary/10 text-foreground ring-1 ring-primary/15" : "hover:bg-muted/70"}`}
                  >
                    <span className="relative shrink-0">
                      <Avatar className="size-11">
                        <AvatarImage src={chat.avatarUrl} alt="" />
                        <AvatarFallback className="bg-gradient-to-br from-fagram-primary to-fagram-secondary font-semibold text-primary-foreground">
                          {name.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      {chat.isOnline && (
                        <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-card bg-fagram-online" aria-label="Online" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{name}</span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">{formatTime(chat.lastMessageDate)}</span>
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-muted-foreground">{chat.lastMessage || "Start a conversation"}</span>
                        {chat.unreadCount > 0 && (
                          <Badge className="h-5 min-w-5 justify-center rounded-full border-0 bg-primary px-1.5 text-[10px] text-primary-foreground">
                            {chat.unreadCount}
                          </Badge>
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
