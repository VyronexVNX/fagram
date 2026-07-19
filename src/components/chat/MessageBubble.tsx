import { motion } from "framer-motion";
import { Check, CheckCheck, Clock, AlertCircle, FileText, Download, Loader2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import type { MediaKind } from "@/lib/telegram/dialogs";

interface Message {
  id: string;
  content: string;
  senderId: string;
  senderName?: string;
  timestamp: Date;
  isRead: boolean;
  mediaKind?: MediaKind;
  mediaUrl?: string;
  mediaMime?: string;
  mediaFileName?: string;
  mediaSize?: number;
  pending?: boolean;
  failed?: boolean;
}

interface MessageBubbleProps {
  message: Message;
  isSent: boolean;
  showAvatar: boolean;
  chatAvatar?: string;
  chatName: string;
  showSenderName?: boolean;
  onLoadMedia?: (id: string) => void;
  onRetry?: (id: string) => void;
}

function formatBytes(n?: number) {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function MessageBubble({
  message,
  isSent,
  showAvatar,
  chatAvatar,
  chatName,
  showSenderName,
  onLoadMedia,
  onRetry,
}: MessageBubbleProps) {
  const { mediaKind, mediaUrl } = message;
  const [loadingMedia, setLoadingMedia] = useState(false);

  // Auto-download images so they appear inline like a real Telegram client.
  useEffect(() => {
    if ((mediaKind === "photo" || mediaKind === "sticker") && !mediaUrl && onLoadMedia && !loadingMedia) {
      setLoadingMedia(true);
      onLoadMedia(message.id);
    }
  }, [mediaKind, mediaUrl, message.id, onLoadMedia, loadingMedia]);

  const isImage = mediaKind === "photo" || mediaKind === "sticker";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={`flex items-end gap-2 ${isSent ? "justify-end" : "justify-start"}`}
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
        className={`max-w-[75%] px-3 py-2 ${
          isSent ? "message-bubble-sent text-primary-foreground" : "message-bubble-received text-foreground"
        } ${message.failed ? "ring-1 ring-destructive/60" : ""}`}
      >
        {!isSent && showSenderName && message.senderName && (
          <p className="text-[11px] font-semibold text-primary mb-0.5 truncate max-w-[220px]">
            {message.senderName}
          </p>
        )}

        {isImage && (
          <div className="relative -mx-1 mb-1 rounded-lg overflow-hidden bg-black/20 min-h-[80px] flex items-center justify-center">
            {mediaUrl ? (
              <img
                src={mediaUrl}
                alt={message.mediaFileName || "photo"}
                className="max-w-full max-h-[280px] object-contain"
                loading="lazy"
              />
            ) : (
              <Loader2 className="h-5 w-5 animate-spin opacity-70 my-8" />
            )}
          </div>
        )}

        {mediaKind === "document" && (
          <button
            type="button"
            onClick={() => {
              if (mediaUrl) {
                const a = document.createElement("a");
                a.href = mediaUrl;
                a.download = message.mediaFileName || "file";
                a.click();
              } else {
                onLoadMedia?.(message.id);
              }
            }}
            className="flex items-center gap-2 my-1 px-2 py-1.5 rounded-lg bg-black/15 hover:bg-black/25 transition-colors w-full text-left"
          >
            <div className="p-1.5 rounded-md bg-primary/20">
              {mediaUrl ? <Download className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium truncate">
                {message.mediaFileName || "Document"}
              </p>
              <p className="text-[10px] opacity-70">{formatBytes(message.mediaSize)}</p>
            </div>
          </button>
        )}

        {mediaKind === "video" && (
          <div className="my-1 px-2 py-1.5 rounded-lg bg-black/15 text-xs">🎬 Video · {formatBytes(message.mediaSize)}</div>
        )}
        {mediaKind === "voice" && (
          <div className="my-1 px-2 py-1.5 rounded-lg bg-black/15 text-xs">🎙️ Voice message</div>
        )}

        {message.content && (
          <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{message.content}</p>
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
    </motion.div>
  );
}
