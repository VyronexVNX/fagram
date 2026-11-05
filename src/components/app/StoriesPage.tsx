import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CirclePlus, Loader2, RefreshCw, ShieldCheck, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  getTelegramStories,
  getTelegramStoryMedia,
  markTelegramStoriesRead,
  publishTelegramStory,
  type TelegramStory,
  type TelegramStoryGroup,
} from "@/lib/telegram/stories";

type ViewerState = { peerId: string; storyId: number } | null;

function initialsFor(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "T";
}

function formatStoryDate(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(timestamp));
}

export function StoriesPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [viewer, setViewer] = useState<ViewerState>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [privacy, setPrivacy] = useState<"contacts" | "everyone">("contacts");
  const [uploadError, setUploadError] = useState<string | null>(null);

  const storiesQuery = useQuery({
    queryKey: ["telegram-stories"],
    queryFn: getTelegramStories,
    staleTime: 30_000,
  });
  const groups = useMemo(() => storiesQuery.data?.groups ?? [], [storiesQuery.data?.groups]);
  const allStories = useMemo(
    () => groups.flatMap((group) => group.stories.map((story) => ({ group, story }))),
    [groups],
  );
  const activeEntry = viewer
    ? allStories.find((entry) => entry.group.peer.id === viewer.peerId && entry.story.id === viewer.storyId)
    : undefined;
  const activeGroup = activeEntry?.group;
  const activeStory = activeEntry?.story;
  const activeIndex = activeEntry ? allStories.indexOf(activeEntry) : -1;

  const storyMediaQuery = useQuery({
    queryKey: ["telegram-story-media", activeGroup?.peer.type, activeGroup?.peer.id, activeStory?.id],
    enabled: Boolean(activeGroup && activeStory),
    queryFn: () => getTelegramStoryMedia(activeGroup!.peer, activeStory!.id),
    staleTime: Infinity,
  });

  const readMutation = useMutation({
    mutationFn: ({ peer, maxId }: { peer: TelegramStoryGroup["peer"]; maxId: number }) => markTelegramStoriesRead(peer, maxId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["telegram-stories"] }),
  });

  const publishMutation = useMutation({
    mutationFn: () => {
      if (!selectedFile) throw new Error("Choose a photo before publishing.");
      return publishTelegramStory(selectedFile, caption, privacy);
    },
    onSuccess: () => {
      toast.success("Story shared with Telegram.");
      setComposerOpen(false);
      setSelectedFile(null);
      setCaption("");
      setUploadError(null);
      void queryClient.invalidateQueries({ queryKey: ["telegram-stories"] });
    },
    onError: (error) => setUploadError(error instanceof Error ? error.message : "The story could not be shared."),
  });

  function openStory(group: TelegramStoryGroup, story: TelegramStory) {
    setViewer({ peerId: group.peer.id, storyId: story.id });
    if (!story.isRead) readMutation.mutate({ peer: group.peer, maxId: story.id });
  }

  function stepViewer(direction: -1 | 1) {
    const nextEntry = allStories[activeIndex + direction];
    if (!nextEntry) return;
    setViewer({ peerId: nextEntry.group.peer.id, storyId: nextEntry.story.id });
    if (!nextEntry.story.isRead) readMutation.mutate({ peer: nextEntry.group.peer, maxId: nextEntry.story.id });
  }

  function selectPhoto(file?: File) {
    setUploadError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setUploadError("Choose a JPEG, PNG, or WebP photo.");
      setSelectedFile(null);
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setUploadError("Story photos must be 3 MB or smaller.");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }

  const ownStoryGroup = groups.find((group) => group.isOwn && group.stories.length > 0);

  return (
    <div className="scrollbar-hide h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 pb-8 sm:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-primary">Telegram Stories</p>
            <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Status</h1>
            <p className="mt-2 text-sm text-muted-foreground">Share a moment or catch up with people you follow.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="icon" aria-label="Refresh stories" onClick={() => void storiesQuery.refetch()} disabled={storiesQuery.isFetching}>
              <RefreshCw className={storiesQuery.isFetching ? "animate-spin" : undefined} aria-hidden="true" />
            </Button>
            <Button type="button" onClick={() => setComposerOpen(true)}>
              <CirclePlus aria-hidden="true" />
              Add story
            </Button>
          </div>
        </header>

        {storiesQuery.isError && (
          <Alert variant="destructive">
            <AlertTitle>Stories could not be loaded</AlertTitle>
            <AlertDescription>{storiesQuery.error instanceof Error ? storiesQuery.error.message : "Try refreshing the stories list."}</AlertDescription>
          </Alert>
        )}

        <Card className="rounded-3xl border-border/70 shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Recent stories</CardTitle>
            <CardDescription>Stories are loaded from your signed-in Telegram account.</CardDescription>
          </CardHeader>
          <CardContent>
            {storiesQuery.isLoading ? (
              <div className="flex min-h-40 items-center justify-center" role="status" aria-label="Loading Telegram stories">
                <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
              </div>
            ) : allStories.length === 0 ? (
              <div className="flex min-h-52 flex-col items-center justify-center rounded-2xl bg-muted/40 px-5 py-8 text-center">
                <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <CirclePlus aria-hidden="true" />
                </div>
                <p className="mt-4 text-sm font-semibold">No recent stories</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                  Telegram Stories from your contacts will appear here. Share a photo to create your first story.
                </p>
                <Button type="button" className="mt-4" onClick={() => setComposerOpen(true)}>
                  <Upload aria-hidden="true" />
                  Share a photo
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-5">
                <button type="button" className="flex w-20 flex-col items-center gap-2 text-center" onClick={() => ownStoryGroup ? openStory(ownStoryGroup, ownStoryGroup.stories[0]) : setComposerOpen(true)}>
                  <span className="relative flex size-[68px] items-center justify-center rounded-full border-2 border-dashed border-primary/50 bg-primary/5 text-primary">
                    {ownStoryGroup ? <Avatar className="size-14"><AvatarFallback className="bg-primary/10 font-semibold text-primary">You</AvatarFallback></Avatar> : <CirclePlus aria-hidden="true" />}
                    {!ownStoryGroup && <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground"><CirclePlus aria-hidden="true" /></span>}
                  </span>
                  <span className="w-full truncate text-xs font-medium">Your story</span>
                </button>
                {groups.filter((group) => !group.isOwn && group.stories.length > 0).map((group) => (
                  <button key={`${group.peer.type}:${group.peer.id}`} type="button" className="flex w-20 flex-col items-center gap-2 text-center" onClick={() => openStory(group, group.stories[0])}>
                    <span className={`flex size-[68px] items-center justify-center rounded-full p-1 ${group.hasUnread ? "bg-gradient-to-br from-fagram-primary to-fagram-secondary" : "bg-border"}`}>
                      <Avatar className="size-14 border-2 border-card">
                        <AvatarFallback className="bg-secondary font-semibold text-secondary-foreground">{initialsFor(group.name)}</AvatarFallback>
                      </Avatar>
                    </span>
                    <span className="w-full truncate text-xs font-medium">{group.name}</span>
                    {group.hasUnread && <Badge variant="secondary" className="-mt-1 px-1.5 py-0 text-[9px]">New</Badge>}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Alert className="border-primary/20 bg-primary/5">
          <ShieldCheck aria-hidden="true" />
          <AlertTitle>Story privacy</AlertTitle>
          <AlertDescription>New stories default to Telegram contacts. Choose Everyone in the composer only when you want a wider audience.</AlertDescription>
        </Alert>
      </div>

      <Dialog open={composerOpen} onOpenChange={(open) => { setComposerOpen(open); if (!open) setUploadError(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share a Telegram story</DialogTitle>
            <DialogDescription>Choose a photo and audience. Telegram will publish it from your account.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="story-photo" className="text-sm font-medium">Photo</label>
              <Input
                ref={fileInputRef}
                id="story-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => selectPhoto(event.target.files?.[0])}
                aria-describedby="story-photo-help"
              />
              <p id="story-photo-help" className="text-xs text-muted-foreground">JPEG, PNG, or WebP · up to 3 MB</p>
              {selectedFile && <p className="truncate text-xs font-medium">Selected: {selectedFile.name}</p>}
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="story-caption" className="text-sm font-medium">Caption</label>
              <Textarea id="story-caption" value={caption} onChange={(event) => setCaption(event.target.value.slice(0, 1024))} placeholder="Add a caption" maxLength={1024} />
              <p className="text-right text-xs text-muted-foreground">{caption.length}/1024</p>
            </div>
            <div className="flex flex-col gap-2">
              <p id="story-privacy-label" className="text-sm font-medium">Audience</p>
              <ToggleGroup
                type="single"
                value={privacy}
                onValueChange={(value) => { if (value === "contacts" || value === "everyone") setPrivacy(value); }}
                aria-labelledby="story-privacy-label"
                className="grid grid-cols-2 gap-2"
              >
                <ToggleGroupItem value="contacts" variant="outline" className="h-10 rounded-xl">My contacts</ToggleGroupItem>
                <ToggleGroupItem value="everyone" variant="outline" className="h-10 rounded-xl">Everyone</ToggleGroupItem>
              </ToggleGroup>
            </div>
            {uploadError && (
              <Alert variant="destructive">
                <AlertTitle>Story not shared</AlertTitle>
                <AlertDescription>{uploadError}</AlertDescription>
              </Alert>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setComposerOpen(false)}>Cancel</Button>
            <Button type="button" onClick={() => publishMutation.mutate()} disabled={!selectedFile || publishMutation.isPending}>
              {publishMutation.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
              Share story
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(activeStory)} onOpenChange={(open) => { if (!open) setViewer(null); }}>
        <DialogContent className="max-w-3xl overflow-hidden p-0 sm:rounded-3xl">
          <DialogHeader className="px-5 pt-5">
            <DialogTitle className="text-base">{activeGroup?.isOwn ? "Your story" : activeGroup?.name || "Telegram story"}</DialogTitle>
            <DialogDescription>{activeStory ? formatStoryDate(activeStory.date) : ""}</DialogDescription>
          </DialogHeader>
          <div className="relative flex min-h-[50vh] items-center justify-center bg-muted/40 px-12 py-4">
            {storyMediaQuery.isLoading ? (
              <Loader2 className="size-7 animate-spin text-primary" aria-label="Loading story media" />
            ) : storyMediaQuery.isError ? (
              <div className="max-w-sm text-center">
                <p className="text-sm font-medium">Media unavailable</p>
                <p className="mt-1 text-xs text-muted-foreground">{storyMediaQuery.error instanceof Error ? storyMediaQuery.error.message : "This story could not be opened."}</p>
              </div>
            ) : activeStory?.mediaKind === "video" ? (
              <video src={storyMediaQuery.data} controls playsInline className="max-h-[65vh] max-w-full rounded-xl" aria-label={`Story video from ${activeGroup?.name || "Telegram contact"}`} />
            ) : storyMediaQuery.data ? (
              <img src={storyMediaQuery.data} alt={activeStory?.caption || `Telegram story from ${activeGroup?.name || "contact"}`} className="max-h-[65vh] max-w-full rounded-xl object-contain" />
            ) : (
              <p className="text-sm text-muted-foreground">No media preview is available.</p>
            )}
            <Button type="button" variant="secondary" size="icon" className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full" onClick={() => stepViewer(-1)} disabled={activeIndex <= 0} aria-label="Previous story">
              <ArrowLeft aria-hidden="true" />
            </Button>
            <Button type="button" variant="secondary" size="icon" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full" onClick={() => stepViewer(1)} disabled={activeIndex < 0 || activeIndex >= allStories.length - 1} aria-label="Next story">
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
          <DialogFooter className="flex-row items-center justify-between gap-3 px-5 pb-5">
            <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{activeStory?.caption || ""}</p>
            {activeGroup?.isOwn && <Badge variant="outline">Your story</Badge>}
            <Button type="button" variant="ghost" size="icon" onClick={() => setViewer(null)} aria-label="Close story">
              <X aria-hidden="true" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
