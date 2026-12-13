import { useDeferredValue, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Film, Loader2, Search, Smile, Sparkles, Sticker } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  downloadStickerThumbnails,
  getCustomEmoji,
  getEmojiGroups,
  getEmojiStickers,
  getGifResults,
  getStickerCategory,
  type EmojiDocumentsResponse,
  type EmojiGroup,
  type EmojiGroupsResponse,
  type EmojiScope,
  type GifResult,
  type StickerItem,
} from "@/lib/telegram/dialogs";

type PickerMode = "chat" | "status" | "profile";
type PickerTab = "emoji" | "custom" | "stickers" | "gif";

type TelegramMediaPickerProps = {
  mode?: PickerMode;
  peer?: { type?: string; id?: string } | null;
  disabled?: boolean;
  onSelectEmoji?: (emoji: string) => void;
  onSelectSticker?: (sticker: StickerItem) => void;
  onSelectCustomEmoji?: (emoji: string, documentId: string) => void;
  onSelectGif?: (queryId: string, resultId: string) => void;
  onSetEmojiStatus?: (documentId: string | null) => Promise<void> | void;
  onSetProfileEmoji?: (documentId: string) => Promise<void> | void;
};

const tabs: Array<{ id: PickerTab; label: string; icon: typeof Smile }> = [
  { id: "emoji", label: "Emoji", icon: Smile },
  { id: "custom", label: "Custom", icon: Sparkles },
  { id: "stickers", label: "Stickers", icon: Sticker },
  { id: "gif", label: "GIF", icon: Film },
];

export function TelegramMediaPicker({
  mode = "chat",
  peer,
  disabled = false,
  onSelectEmoji,
  onSelectSticker,
  onSelectCustomEmoji,
  onSelectGif,
  onSetEmojiStatus,
  onSetProfileEmoji,
}: TelegramMediaPickerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<PickerTab>(mode === "chat" ? "emoji" : "custom");
  const [groupTitle, setGroupTitle] = useState("");
  const [selectedEmoticon, setSelectedEmoticon] = useState("");
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const scope: EmojiScope = mode === "status" ? "status" : mode === "profile" ? "profile" : "emoji";
  const groupsKey = ["telegram-emoji-groups", scope] as const;
  const groupsQuery = useQuery({
    queryKey: groupsKey,
    queryFn: async () => {
      const previous = queryClient.getQueryData<EmojiGroupsResponse>(groupsKey);
      const response = await getEmojiGroups(scope, previous?.hash ?? 0);
      return response.notModified && previous ? previous : response;
    },
    enabled: open,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const groups = groupsQuery.data?.groups ?? [];
  const activeGroup = groups.find((group) => group.title === groupTitle) ?? groups[0];
  const emoticons = useMemo(() => activeGroup?.emoticons ?? [], [activeGroup]);
  const activeEmoticon = emoticons.includes(selectedEmoticon) ? selectedEmoticon : emoticons[0] ?? "";
  const docsKey = ["telegram-emoji-documents", scope, mode === "chat" ? tab : "custom", activeEmoticon] as const;
  const documentsQuery = useQuery({
    queryKey: docsKey,
    queryFn: async () => {
      const previous = queryClient.getQueryData<EmojiDocumentsResponse>(docsKey);
      const response = mode === "chat" && tab === "stickers"
        ? await getStickerCategory(activeEmoticon, previous?.hash ?? "0")
        : await getCustomEmoji(activeEmoticon, previous?.hash ?? "0");
      return response.notModified && previous ? previous : response;
    },
    enabled: open && !!activeEmoticon && (mode !== "chat" || tab === "custom" || tab === "stickers"),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const installedEmojiKey = ["telegram-installed-emoji-stickers"] as const;
  const installedEmojiQuery = useQuery({
    queryKey: installedEmojiKey,
    queryFn: async () => {
      const previous = queryClient.getQueryData<EmojiDocumentsResponse>(installedEmojiKey);
      const response = await getEmojiStickers(previous?.hash ?? "0");
      return response.notModified && previous ? previous : response;
    },
    enabled: open && mode === "chat" && tab === "custom",
    staleTime: 5 * 60_000,
    retry: false,
  });

  const deferredSearch = useDeferredValue(search.trim());
  const gifsQuery = useQuery({
    queryKey: ["telegram-gif-results", peer?.type, peer?.id, deferredSearch],
    queryFn: () => getGifResults(peer, deferredSearch),
    enabled: open && mode === "chat" && tab === "gif" && !!peer?.id,
    staleTime: 60_000,
    retry: false,
  });

  const visibleStickers = useMemo(() => {
    const listed = mode === "chat" && tab === "custom"
      ? [...(documentsQuery.data?.stickers ?? []), ...(installedEmojiQuery.data?.stickers ?? [])]
      : documentsQuery.data?.stickers ?? [];
    return listed.filter((item, index) => listed.findIndex((candidate) => candidate.id === item.id) === index).slice(0, 20);
  }, [documentsQuery.data?.stickers, installedEmojiQuery.data?.stickers, mode, tab]);

  const previewsQuery = useQuery({
    queryKey: ["telegram-sticker-previews", visibleStickers.map((item) => item.id)],
    queryFn: () => downloadStickerThumbnails(visibleStickers),
    enabled: open && visibleStickers.length > 0 && (mode !== "chat" || tab === "custom" || tab === "stickers"),
    staleTime: 10 * 60_000,
    retry: false,
  });
  const previewById = new Map((previewsQuery.data ?? []).map((preview) => [preview.id, preview.url]));

  const filteredEmoticons = useMemo(() => {
    const normalized = search.trim();
    return normalized ? emoticons.filter((emoji) => emoji.includes(normalized)) : emoticons;
  }, [emoticons, search]);

  const isProfileMode = mode !== "chat";
  const triggerLabel = mode === "status" ? "Choose emoji status" : mode === "profile" ? "Choose emoji profile photo" : "Open emoji, sticker, or GIF picker";
  const groupsLoading = groupsQuery.isLoading;
  const documentsLoading = documentsQuery.isLoading || (mode === "chat" && tab === "custom" && installedEmojiQuery.isLoading);

  async function chooseProfileEmoji(documentId: string) {
    try {
      if (mode === "status") await onSetEmojiStatus?.(documentId);
      else await onSetProfileEmoji?.(documentId);
      toast.success(mode === "status" ? "Emoji status updated." : "Emoji profile photo updated.");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Telegram could not update this emoji setting.");
    }
  }

  async function clearStatus() {
    try {
      await onSetEmojiStatus?.(null);
      toast.success("Emoji status cleared.");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Telegram could not clear the emoji status.");
    }
  }

  function selectGroup(group: EmojiGroup) {
    setGroupTitle(group.title);
    setSelectedEmoticon(group.emoticons[0] ?? "");
  }

  function selectSticker(item: StickerItem) {
    if (isProfileMode) void chooseProfileEmoji(item.id);
    else if (item.isCustomEmoji) {
      onSelectCustomEmoji?.(item.emoji, item.id);
      setOpen(false);
    } else {
      onSelectSticker?.(item);
      setOpen(false);
    }
  }

  function selectGif(item: GifResult) {
    const queryId = gifsQuery.data?.queryId;
    if (!queryId) return;
    onSelectGif?.(queryId, item.id);
    setOpen(false);
  }

  function renderEmojiPanel() {
    if (groupsLoading) return <PickerStatus label="Loading Telegram emoji categories…" />;
    if (groupsQuery.isError) return <PickerError onRetry={() => void groupsQuery.refetch()} />;
    return (
      <>
        <div className="flex items-center gap-2 px-3 pt-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter by emoji symbol"
            aria-label="Filter emoji by symbol"
            className="h-8 border-0 bg-muted/60 text-sm"
          />
        </div>
        <GroupPicker groups={groups} activeGroup={activeGroup} onSelect={selectGroup} />
        <ScrollArea className="h-56 px-3 pb-3">
          {filteredEmoticons.length > 0 ? (
            <div className="grid grid-cols-8 gap-1 pt-2">
              {filteredEmoticons.map((emoji, index) => (
                <button
                  key={`${emoji}-${index}`}
                  type="button"
                  onClick={() => { onSelectEmoji?.(emoji); setOpen(false); }}
                  className="flex size-9 items-center justify-center rounded-lg text-xl transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Insert ${emoji}`}
                >{emoji}</button>
              ))}
            </div>
          ) : <p className="py-8 text-center text-sm text-muted-foreground">No emoji in this category match.</p>}
        </ScrollArea>
      </>
    );
  }

  function renderDocumentPanel() {
    if (groupsLoading) return <PickerStatus label="Loading Telegram categories…" />;
    if (groupsQuery.isError) return <PickerError onRetry={() => void groupsQuery.refetch()} />;
    return (
      <>
        <GroupPicker groups={groups} activeGroup={activeGroup} onSelect={selectGroup} />
        <div className="flex items-center gap-2 px-3 pt-3">
          <label htmlFor="telegram-picker-emoticon" className="shrink-0 text-xs text-muted-foreground">Filter</label>
          <select
            id="telegram-picker-emoticon"
            value={activeEmoticon}
            onChange={(event) => setSelectedEmoticon(event.target.value)}
            className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            aria-label="Select an emoji category filter"
          >
            {emoticons.map((emoji, index) => <option key={`${emoji}-${index}`} value={emoji}>{emoji}</option>)}
          </select>
        </div>
        {mode === "status" && <div className="px-3 pt-2"><Button type="button" variant="outline" size="sm" onClick={() => void clearStatus()}>Clear status</Button></div>}
        {documentsLoading ? <PickerStatus label="Loading Telegram stickers…" /> : documentsQuery.isError ? (
          <PickerError onRetry={() => void documentsQuery.refetch()} />
        ) : (
          <ScrollArea className="h-56 px-3 pb-3">
            {visibleStickers.length > 0 ? (
              <div className="grid grid-cols-4 gap-2 pt-3">
                {visibleStickers.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectSticker(item)}
                    className="flex aspect-square min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-border/70 bg-muted/30 p-2 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`${isProfileMode ? "Choose" : item.isCustomEmoji ? "Send custom emoji" : "Send sticker"} ${item.emoji}`}
                    title={item.setName || item.emoji}
                  >
                    {previewById.has(item.id) ? (
                      <img src={previewById.get(item.id)} alt="" className="size-12 object-contain" loading="lazy" />
                    ) : <span aria-hidden="true" className="text-3xl">{item.emoji}</span>}
                    <span className="max-w-full truncate text-[10px] text-muted-foreground">{item.isCustomEmoji ? "Custom" : item.setName || "Sticker"}</span>
                  </button>
                ))}
              </div>
            ) : <p className="py-8 text-center text-sm text-muted-foreground">No items in this category.</p>}
          </ScrollArea>
        )}
      </>
    );
  }

  function renderGifPanel() {
    if (!peer?.id) return <PickerStatus label="Choose a chat to search Telegram GIFs." />;
    return (
      <>
        <div className="flex items-center gap-2 px-3 pt-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search GIFs"
            aria-label="Search Telegram GIFs"
            className="h-8 border-0 bg-muted/60 text-sm"
          />
        </div>
        {gifsQuery.isLoading ? <PickerStatus label="Searching Telegram GIFs…" /> : gifsQuery.isError ? (
          <PickerError onRetry={() => void gifsQuery.refetch()} />
        ) : (
          <ScrollArea className="h-64 px-3 pb-3">
            {gifsQuery.data?.results.length ? (
              <div className="grid grid-cols-2 gap-2 pt-3">
                {gifsQuery.data.results.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectGif(item)}
                    className="group relative flex aspect-video min-w-0 items-end overflow-hidden rounded-xl border border-border bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`Send GIF: ${item.title}`}
                  >
                    {item.thumbnail && <img src={item.thumbnail} alt="" className="absolute inset-0 size-full object-cover transition-transform group-hover:scale-105" loading="lazy" />}
                    <span className="relative z-10 w-full truncate bg-background/80 px-2 py-1 text-xs text-foreground backdrop-blur-sm">{item.title}</span>
                  </button>
                ))}
              </div>
            ) : <p className="py-8 text-center text-sm text-muted-foreground">No GIFs found. Try another search.</p>}
          </ScrollArea>
        )}
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant={isProfileMode ? "outline" : "ghost"} size={isProfileMode ? "sm" : "icon"} disabled={disabled} aria-label={triggerLabel} title={triggerLabel}>
          {mode === "profile" ? "Profile emoji" : mode === "status" ? "Emoji status" : <Smile aria-hidden="true" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" side="top" className="w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden p-0">
        <div className="border-b border-border px-3 py-2">
          <p className="text-sm font-semibold">{mode === "profile" ? "Emoji profile photo" : mode === "status" ? "Emoji status" : "Telegram media"}</p>
          <p className="text-xs text-muted-foreground">{mode === "profile" ? "Choose a Telegram custom emoji for your profile photo." : mode === "status" ? "Choose a Telegram emoji to display as your status." : "Browse by Telegram category."}</p>
        </div>
        {mode === "chat" ? (
          <Tabs value={tab} onValueChange={(value) => setTab(value as PickerTab)}>
            <TabsList className="grid h-10 w-full grid-cols-4 rounded-none border-b border-border bg-transparent p-1">
              {tabs.map(({ id, label, icon: Icon }) => <TabsTrigger key={id} value={id} className="gap-1 px-1.5 text-xs"><Icon className="size-3.5" aria-hidden="true" />{label}</TabsTrigger>)}
            </TabsList>
            <TabsContent value="emoji" className="mt-0">{renderEmojiPanel()}</TabsContent>
            <TabsContent value="custom" className="mt-0">{renderDocumentPanel()}</TabsContent>
            <TabsContent value="stickers" className="mt-0">{renderDocumentPanel()}</TabsContent>
            <TabsContent value="gif" className="mt-0">{renderGifPanel()}</TabsContent>
          </Tabs>
        ) : renderDocumentPanel()}
      </PopoverContent>
    </Popover>
  );
}

function GroupPicker({ groups, activeGroup, onSelect }: { groups: EmojiGroup[]; activeGroup?: EmojiGroup; onSelect: (group: EmojiGroup) => void }) {
  if (groups.length === 0) return <p className="px-3 pt-4 text-center text-sm text-muted-foreground">Telegram returned no categories.</p>;
  return (
    <div role="tablist" aria-label="Telegram emoji categories" className="flex gap-1 overflow-x-auto border-b border-border px-2 py-2">
      {groups.map((group) => {
        const active = group.title === activeGroup?.title;
        return (
          <button
            key={group.title}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={group.title}
            title={group.title}
            onClick={() => onSelect(group)}
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
          >{group.emoticons[0] || "•"}</button>
        );
      })}
    </div>
  );
}

function PickerStatus({ label }: { label: string }) {
  return <div role="status" className="flex h-40 items-center justify-center gap-2 px-4 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true" />{label}</div>;
}

function PickerError({ onRetry }: { onRetry: () => void }) {
  return <div className="flex h-40 flex-col items-center justify-center gap-2 px-4 text-center"><p role="alert" className="text-sm text-muted-foreground">Telegram could not load this category.</p><Button type="button" size="sm" variant="outline" onClick={onRetry}>Try again</Button></div>;
}
