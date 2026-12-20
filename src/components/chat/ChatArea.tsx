import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Phone, Video, MoreVertical, Plus, Mic, Send, ArrowLeft, Loader2, Square, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { MessageBubble } from "./MessageBubble";
import { TypingIndicator } from "./TypingIndicator";
import { TelegramMediaPicker } from "./TelegramMediaPicker";
import type { MediaKind, StickerItem } from "@/lib/telegram/dialogs";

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
  replyToId?: string;
  reactions?: Array<{ emoji: string; count: number; chosen: boolean }>;
}

interface ChatAreaProps {
  chatName: string;
  chatAvatar?: string;
  isOnline: boolean;
  isGroup?: boolean;
  chatKind?: "user" | "group" | "channel";
  peer?: { type?: string; id?: string } | null;
  onOpenProfile?: () => void;
  messages: Message[];
  currentUserId: string;
  isTyping?: boolean;
  onTyping?: () => void;
  onSendMessage: (content: string, replyToId?: string) => void;
  onSendAttachment?: (file: File, caption?: string, replyToId?: string) => void;
  onSendVoice?: (file: File, duration: number, replyToId?: string) => void;
  onSendSticker?: (sticker: StickerItem) => void;
  onSendCustomEmoji?: (emoji: string, documentId: string) => void;
  onSendGif?: (queryId: string, resultId: string) => void;
  onEditMessage?: (messageId: string, text: string) => Promise<boolean | void> | boolean | void;
  onDeleteMessage?: (messageId: string) => void;
  onReact?: (messageId: string, emoji: string) => void;
  onLoadMedia?: (id: string) => void;
  onRetry?: (id: string) => void;
  onLoadOlder?: () => void;
  loadingMore?: boolean;
  hasMore?: boolean;
  onBack?: () => void;
  showBackButton?: boolean;
  loading?: boolean;
}

function formatElapsed(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function messagePreview(message: Message) {
  if (message.content) return message.content;
  if (message.mediaFileName) return message.mediaFileName;
  if (message.mediaKind === "photo") return "Photo";
  if (message.mediaKind === "video") return "Video";
  if (message.mediaKind === "voice") return "Voice message";
  if (message.mediaKind === "sticker") return "Sticker";
  if (message.mediaKind === "gif") return "GIF";
  return "Message";
}

export function ChatArea({
  chatName,
  chatAvatar,
  isOnline,
  isGroup,
  chatKind,
  peer,
  onOpenProfile,
  messages,
  currentUserId,
  isTyping,
  onTyping,
  onSendMessage,
  onSendAttachment,
  onSendVoice,
  onSendSticker,
  onSendCustomEmoji,
  onSendGif,
  onEditMessage,
  onDeleteMessage,
  onReact,
  onLoadMedia,
  onRetry,
  onLoadOlder,
  loadingMore,
  hasMore,
  onBack,
  showBackButton = false,
  loading = false,
}: ChatAreaProps) {
  const [newMessage, setNewMessage] = useState("");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isRequestingMicrophone, setIsRequestingMicrophone] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevScrollHeightRef = useRef<number | null>(null);
  const prevFirstIdRef = useRef<string | null>(null);
  const lastKnownIdRef = useRef<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef(0);
  const shouldSendRecordingRef = useRef(false);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      shouldSendRecordingRef.current = false;
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const interval = window.setInterval(() => {
      setRecordingSeconds(Math.floor((Date.now() - recordingStartedAtRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRecording]);

  // Auto-scroll to bottom when a NEW message arrives at the end,
  // but preserve position when older messages are prepended.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const lastId = messages[messages.length - 1]?.id ?? null;
    const firstId = messages[0]?.id ?? null;

    // Older messages were prepended → keep visual position stable.
    if (
      prevScrollHeightRef.current != null &&
      prevFirstIdRef.current &&
      firstId !== prevFirstIdRef.current
    ) {
      const delta = el.scrollHeight - prevScrollHeightRef.current;
      el.scrollTop = el.scrollTop + delta;
      prevScrollHeightRef.current = null;
    } else if (lastId && lastId !== lastKnownIdRef.current) {
      // New message at bottom.
      el.scrollTop = el.scrollHeight;
    }
    lastKnownIdRef.current = lastId;
    prevFirstIdRef.current = firstId;
  }, [messages]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollTop < 120 && hasMore && !loadingMore && onLoadOlder) {
      prevScrollHeightRef.current = el.scrollHeight;
      onLoadOlder();
    }
  };

  const clearComposer = () => {
    setNewMessage("");
    setReplyTo(null);
    setEditingMessage(null);
  };

  const handleSend = async () => {
    const content = newMessage.trim();
    if (!content || isRecording) return;

    if (editingMessage) {
      if (!onEditMessage) return;
      const saved = await onEditMessage(editingMessage.id, content);
      if (saved === false) return;
    } else {
      onSendMessage(content, replyTo?.id);
    }

    clearComposer();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape" && (replyTo || editingMessage)) {
      e.preventDefault();
      clearComposer();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleReply = (message: Message) => {
    setEditingMessage(null);
    setReplyTo(message);
  };

  const handleEdit = (message: Message) => {
    setReplyTo(null);
    setEditingMessage(message);
    setNewMessage(message.content);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onSendAttachment && !editingMessage) {
      onSendAttachment(file, newMessage.trim() || undefined, replyTo?.id);
      clearComposer();
    }
    e.target.value = "";
  };

  const startVoiceRecording = async () => {
    const sendVoice = onSendVoice;
    if (!sendVoice || isRecording || isRequestingMicrophone) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("Voice recording is not supported in this browser.");
      return;
    }

    setIsRequestingMicrophone(true);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const mimeType = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"].find((type) =>
        MediaRecorder.isTypeSupported(type)
      );
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      streamRef.current = stream;
      recorderRef.current = recorder;
      recordingChunksRef.current = [];
      recordingStartedAtRef.current = Date.now();
      shouldSendRecordingRef.current = true;
      setRecordingSeconds(0);

      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) recordingChunksRef.current.push(event.data);
      });
      recorder.addEventListener("stop", () => {
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const duration = Math.max(1, Math.round((Date.now() - recordingStartedAtRef.current) / 1000));
        const shouldSend = shouldSendRecordingRef.current;
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        shouldSendRecordingRef.current = false;

        if (mountedRef.current) {
          setIsRecording(false);
          setIsRequestingMicrophone(false);
          setRecordingSeconds(0);
        }

        if (shouldSend && blob.size > 0) {
          const subtype = blob.type.split("/")[1]?.split(";")[0] || "webm";
          const extension = subtype === "ogg" ? "ogg" : subtype === "mp4" ? "m4a" : "webm";
          const file = new File([blob], `voice-note.${extension}`, { type: blob.type || "audio/webm" });
          if (mountedRef.current) setReplyTo(null);
          sendVoice(file, duration, replyTo?.id);
        }
      }, { once: true });

      recorder.start();
      setIsRecording(true);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      if (mountedRef.current) toast.error("Unable to access the microphone. Check your browser permissions and try again.");
    } finally {
      if (mountedRef.current) setIsRequestingMicrophone(false);
    }
  };

  const stopVoiceRecording = () => {
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") recorder.stop();
  };

  const cancelVoiceRecording = () => {
    shouldSendRecordingRef.current = false;
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") {
      recorder.stop();
    } else {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setIsRecording(false);
      setRecordingSeconds(0);
    }
  };

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-background px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          {showBackButton && (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onBack}
              aria-label="Back to chats"
              className="rounded-full p-1.5 text-foreground transition-colors hover:bg-secondary md:hidden"
            >
              <ArrowLeft className="size-5" />
            </motion.button>
          )}
          <button type="button" onClick={onOpenProfile} disabled={!onOpenProfile} aria-label={`View ${chatName} profile`} className="flex min-w-0 items-center gap-2.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default">
            <Avatar className="size-10">
              <AvatarImage src={chatAvatar} alt="" />
              <AvatarFallback className="bg-secondary text-sm font-semibold text-secondary-foreground">
                {chatName.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold leading-tight text-foreground">{chatName}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {isTyping ? (
                  <span className="text-foreground">typing…</span>
                ) : isOnline ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-fagram-online" />
                    online
                  </span>
                ) : chatKind === "channel" ? (
                  "channel"
                ) : isGroup ? (
                  "group"
                ) : (
                  "View profile"
                )}
              </span>
            </span>
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} aria-label="Voice call" title="Voice call" className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
            <Phone className="size-[18px]" />
          </motion.button>
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} aria-label="Video call" title="Video call" className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
            <Video className="size-[18px]" />
          </motion.button>
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} aria-label="Chat options" title="Chat options" className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
            <MoreVertical className="size-[18px]" />
          </motion.button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} onScroll={handleScroll} className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 scrollbar-hide">
        {loadingMore && (
          <div className="flex justify-center py-2">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}
        {!hasMore && messages.length > 0 && (
          <p className="text-center text-[10px] text-muted-foreground py-1">Beginning of chat</p>
        )}
        {loading && messages.length === 0 && (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        )}
        <AnimatePresence mode="popLayout">
          {messages.map((message, index) => (
            <MessageBubble
              key={message.id}
              message={message}
              isSent={message.senderId === currentUserId}
              showAvatar={index === 0 || messages[index - 1]?.senderId !== message.senderId}
              chatAvatar={chatAvatar}
              chatName={chatName}
              showSenderName={!!isGroup}
              onLoadMedia={onLoadMedia}
              onRetry={onRetry}
              onReply={handleReply}
              onEdit={onEditMessage ? handleEdit : undefined}
              onDelete={onDeleteMessage}
              onReact={onReact}
            />
          ))}
        </AnimatePresence>

        {isTyping && <TypingIndicator />}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border bg-background px-3 py-3">
        {(replyTo || editingMessage) && (
          <div className="mb-2 flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2">
            <div className="min-w-0 flex-1 border-l-2 border-primary pl-2">
              <p className="truncate text-xs font-semibold text-primary">
                {editingMessage
                  ? "Editing message"
                  : `Replying to ${replyTo?.senderId === currentUserId ? "You" : replyTo?.senderName || chatName}`}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {messagePreview(editingMessage || replyTo!)}
              </p>
            </div>
            <button
              type="button"
              onClick={clearComposer}
              className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label={editingMessage ? "Cancel editing" : "Cancel reply"}
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {isRecording && (
          <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2">
            <div role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-foreground">
              <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-destructive" />
              Recording voice note
              <span className="font-mono text-muted-foreground">{formatElapsed(recordingSeconds)}</span>
            </div>
            <button
              type="button"
              onClick={cancelVoiceRecording}
              className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Discard voice note"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5 rounded-2xl border border-border bg-card p-1.5 pl-2">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFilePick}
            accept="image/*,video/*,application/pdf,.doc,.docx,.zip,.txt"
          />
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => fileInputRef.current?.click()}
            disabled={isRecording || !!editingMessage || !onSendAttachment}
            className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
            title="Attach a file"
            aria-label="Attach a file"
          >
            <Plus className="size-[18px]" />
          </motion.button>
          <Input
            placeholder={isRecording ? "Recording voice note…" : editingMessage ? "Edit message..." : replyTo ? "Write a reply..." : "Message"}
            value={newMessage}
            onChange={(e) => {
              setNewMessage(e.target.value);
              if (e.target.value.trim()) onTyping?.();
            }}
            onKeyDown={handleKeyDown}
            disabled={isRecording}
            className="h-9 min-w-0 flex-1 border-0 bg-transparent px-1 text-sm shadow-none focus-visible:ring-0"
            aria-label={editingMessage ? "Edit message" : "Message"}
          />
          <TelegramMediaPicker
            peer={peer}
            disabled={isRecording || !!editingMessage}
            onSelectEmoji={(emoji) => setNewMessage((current) => `${current}${emoji}`)}
            onSelectSticker={(sticker) => onSendSticker?.(sticker)}
            onSelectCustomEmoji={(emoji, documentId) => onSendCustomEmoji?.(emoji, documentId)}
            onSelectGif={(queryId, resultId) => onSendGif?.(queryId, resultId)}
          />
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              if (isRecording) stopVoiceRecording();
              else if (newMessage.trim()) void handleSend();
              else void startVoiceRecording();
            }}
            disabled={isRequestingMicrophone || (!newMessage.trim() && !isRecording && !onSendVoice)}
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50",
              isRecording
                ? "bg-destructive text-destructive-foreground"
                : newMessage.trim()
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
            aria-label={isRecording ? "Send voice note" : newMessage.trim() ? "Send message" : "Record voice note"}
            title={isRecording ? "Send voice note" : newMessage.trim() ? "Send message" : "Record voice note"}
          >
            <AnimatePresence mode="wait">
              {isRequestingMicrophone ? (
                <motion.div key="loading" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                  <Loader2 className="size-4 animate-spin" />
                </motion.div>
              ) : isRecording ? (
                <motion.div key="stop" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                  <Square className="size-4" />
                </motion.div>
              ) : newMessage.trim() ? (
                <motion.div key="send" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, rotate: 90 }}>
                  <Send className="size-4" />
                </motion.div>
              ) : (
                <motion.div key="mic" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                  <Mic className="size-4" />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.button>
        </div>
      </div>
    </div>
  );
}
