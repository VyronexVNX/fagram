import { motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  Loader2,
  MoreVertical,
  Pencil,
  Reply,
  SmilePlus,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaKind } from "@/lib/telegram/dialogs";

interface Message {
  id: string;
  content: string;
  senderId: string;
  senderName?: string;
  timestamp: Date;
  isRead: boolean;
  out?: boolean;
  mediaKind?: MediaKind;
  mediaUrl?: string;
  mediaMime?: string;
  mediaFileName?: string;
  mediaSize?: number;
  pending?: boolean;
  failed?: boolean;
  replyToId?: string;
  reactions?: Array<{ emoji: string; count: number; chosen: boolean }>;
}

interface MessageBubbleProps {
  message: Message;
  isSent: boolean;
  showAvatar: boolean;
  chatAvatar?: string;
  chatName: string;
  showSenderName?: boolean;
  onLoadMedia?: (id: string) => void | Promise<void>;
  onRetry?: (id: string) => void;
  onReply?: (message: Message) => void;
  onEdit?: (message: Message) => void;
  onDelete?: (id: string) => void;
  onReact?: (id: string, emoji: string) => void;
}

function formatBytes(n?: number) {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const commonReactions = [
  { emoji: "👍", label: "Like" },
  { emoji: "❤️", label: "Love" },
  { emoji: "😂", label: "Laugh" },
  { emoji: "😮", label: "Surprise" },
  { emoji: "😢", label: "Sad" },
  { emoji: "🙏", label: "Thanks" },
];

export function MessageBubble({
  message,
  isSent,
  showAvatar,
  chatAvatar,
  chatName,
  showSenderName,
  onLoadMedia,
  onRetry,
  onReply,
  onEdit,
  onDelete,
  onReact,
}: MessageBubbleProps) {
  const { mediaKind, mediaUrl } = message;
  const [loadingMedia, setLoadingMedia] = useState(false);
  const autoLoadAttempted = useRef(false);
  const loadMedia = useCallback(async () => {
    if (!onLoadMedia || loadingMedia) return;
    setLoadingMedia(true);
    try {
      await onLoadMedia(message.id);
    } finally {
      setLoadingMedia(false);
    }
  }, [loadingMedia, message.id, onLoadMedia]);

  useEffect(() => {
    const autoLoad = mediaKind === "photo" || mediaKind === "sticker" || mediaKind === "gif";
    if (!autoLoad || mediaUrl || !onLoadMedia || autoLoadAttempted.current) return;
    autoLoadAttempted.current = true;
    void loadMedia().catch(() => {});
  }, [loadMedia, mediaKind, mediaUrl, onLoadMedia]);

  const isImage = mediaKind === "photo" || mediaKind === "sticker" || mediaKind === "gif";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={cn("group flex items-end gap-2", isSent ? "justify-end" : "justify-start")}
    >
      {!isSent && showAvatar && (
        <Avatar className="h-7 w-7">
          <AvatarImage src={chatAvatar} />
          <AvatarFallback className="bg-gradient-to-br from-fagram-primary to-fagram-secondary text-primary-foreground text-[10px] font-semibold">
            {(message.senderName || chatName).charAt(0)}
          </AvatarFallback>
        </Avatar>
      )}
      {!isSent && !showAvatar && <div className="w-7" />}

      <div
        className={cn(
          "max-w-[75%] px-3 py-2",
          isSent ? "message-bubble-sent text-primary-foreground" : "message-bubble-received text-foreground",
          message.failed && "ring-1 ring-destructive/60"
        )}
      >
        {!isSent && showSenderName && message.senderName && (
          <p className="text-[11px] font-semibold text-primary mb-0.5 truncate max-w-[220px]">
            {message.senderName}
          </p>
        )}

        {isImage && (
          <div className="relative -mx-1 mb-1 flex min-h-20 items-center justify-center overflow-hidden rounded-lg bg-black/20">
            {mediaUrl ? (
              <img
                src={mediaUrl}
                alt={message.mediaFileName || (mediaKind === "gif" ? "Animated image" : "Photo")}
                className="max-h-[280px] max-w-full object-contain"
                loading="lazy"
              />
            ) : loadingMedia ? (
              <Loader2 className="my-8 size-5 animate-spin opacity-70" />
            ) : (
              <button
                type="button"
                onClick={() => void loadMedia().catch(() => {})}
                disabled={!onLoadMedia}
                className="px-3 py-2 text-xs text-primary-foreground underline underline-offset-2 disabled:opacity-50"
                aria-label={`Load ${mediaKind || "image"}`}
              >
                Load {mediaKind === "gif" ? "GIF" : mediaKind}
              </button>
            )}
          </div>
        )}

        {mediaKind === "document" && (
          <button
            type="button"
            onClick={() => {
              if (mediaUrl) {
                const anchor = document.createElement("a");
                anchor.href = mediaUrl;
                anchor.download = message.mediaFileName || "file";
                anchor.click();
              } else {
                void loadMedia().catch(() => {});
              }
            }}
            disabled={loadingMedia}
            className="my-1 flex w-full items-center gap-2 rounded-lg bg-black/15 px-2 py-1.5 text-left transition-colors hover:bg-black/25 disabled:opacity-70"
            aria-label={mediaUrl ? `Download ${message.mediaFileName || "document"}` : `Load ${message.mediaFileName || "document"}`}
          >
            <div className="rounded-md bg-primary/20 p-1.5">
              {loadingMedia ? <Loader2 className="size-4 animate-spin" /> : mediaUrl ? <Download className="size-4" /> : <FileText className="size-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{message.mediaFileName || "Document"}</p>
              <p className="text-[10px] opacity-70">{formatBytes(message.mediaSize)}</p>
            </div>
          </button>
        )}

        {mediaKind === "video" && (
          <div className="my-1 min-w-[200px]">
            {mediaUrl ? (
              <video
                controls
                playsInline
                preload="metadata"
                src={mediaUrl}
                className="max-h-[280px] max-w-full rounded-lg"
                aria-label={message.mediaFileName || "Video message"}
              />
            ) : (
              <button
                type="button"
                onClick={() => void loadMedia().catch(() => {})}
                disabled={loadingMedia || !onLoadMedia}
                className="flex w-full items-center gap-2 rounded-lg bg-black/15 px-3 py-2 text-left text-xs hover:bg-black/25 disabled:opacity-70"
              >
                {loadingMedia ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                Load video · {formatBytes(message.mediaSize)}
              </button>
            )}
          </div>
        )}

        {mediaKind === "voice" && (
          <div className="my-1 min-w-[200px]">
            {mediaUrl ? (
              <audio controls preload="none" src={mediaUrl} className="max-w-full" aria-label="Voice message" />
            ) : (
              <button
                type="button"
                onClick={() => void loadMedia().catch(() => {})}
                disabled={loadingMedia || !onLoadMedia}
                className="flex w-full items-center gap-2 rounded-lg bg-black/15 px-3 py-2 text-left text-xs hover:bg-black/25 disabled:opacity-70"
              >
                {loadingMedia ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                Load voice message
              </button>
            )}
          </div>
        )}

        {message.content && (
          <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{message.content}</p>
        )}

        {message.reactions && message.reactions.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1" role="group" aria-label="Message reactions">
            {message.reactions.map((reaction) => {
              const isCustom = reaction.emoji.startsWith("custom:");
              const emoji = isCustom ? "Sticker" : reaction.emoji;
              const className = cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs",
                reaction.chosen ? "border-primary bg-primary/15" : "border-border bg-background/40"
              );
              return isCustom ? (
                <span key={reaction.emoji} className={className} aria-label={`Custom reaction, ${reaction.count}`}>
                  {emoji} <span>{reaction.count}</span>
                </span>
              ) : (
                <button
                  key={reaction.emoji}
                  type="button"
                  className={className}
                  aria-pressed={reaction.chosen}
                  aria-label={`${reaction.emoji}, ${reaction.count} reactions`}
                  onClick={() => onReact?.(message.id, reaction.emoji)}
                >
                  <span aria-hidden="true">{emoji}</span>
                  <span>{reaction.count}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className={`flex items-center gap-1 mt-0.5 ${isSent ? "justify-end" : "justify-start"}`}>
          <span className={`text-[10px] ${isSent ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
            {format(message.timestamp, "HH:mm")}
          </span>
          {isSent && (
            <>
              {message.failed ? (
                <button
                  onClick={() => onRetry?.(message.id)}
                  title="Send failed — click to retry"
                  className="flex items-center gap-0.5"
                >
                  <AlertCircle className="h-3 w-3 text-destructive" />
                </button>
              ) : message.pending ? (
                <Clock className="h-3 w-3 text-primary-foreground/60" />
              ) : message.isRead ? (
                <CheckCheck className="h-3 w-3 text-primary-foreground/80" />
              ) : (
                <Check className="h-3 w-3 text-primary-foreground/70" />
              )}
            </>
          )}
        </div>
      </div>

      {!message.pending && !message.failed && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Message actions"
              title="Message actions"
              className="rounded-full p-1 text-muted-foreground opacity-100 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
            >
              <MoreVertical className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align={isSent ? "end" : "start"} className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => onReply?.(message)} disabled={!onReply}>
                <Reply className="mr-2 size-4" />
                Reply
              </DropdownMenuItem>
              {onReact && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <SmilePlus className="mr-2 size-4" />
                    Add reaction
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {commonReactions.map((reaction) => (
                      <DropdownMenuItem
                        key={reaction.emoji}
                        onSelect={() => onReact(message.id, reaction.emoji)}
                      >
                        <span className="mr-2" aria-hidden="true">{reaction.emoji}</span>
                        {reaction.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              {isSent && message.content && onEdit && (
                <DropdownMenuItem onSelect={() => onEdit(message)}>
                  <Pencil className="mr-2 size-4" />
                  Edit message
                </DropdownMenuItem>
              )}
              {isSent && onDelete && (
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() => {
                    if (window.confirm("Delete this message for everyone?")) onDelete(message.id);
                  }}
                >
                  <Trash2 className="mr-2 size-4" />
                  Delete message
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </motion.div>
  );
}
