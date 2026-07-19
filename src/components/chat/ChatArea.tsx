import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Phone, Video, MoreVertical, Smile, Paperclip, Mic, Send, ArrowLeft, Loader2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { MessageBubble } from "./MessageBubble";
import { TypingIndicator } from "./TypingIndicator";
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

interface ChatAreaProps {
  chatName: string;
  chatAvatar?: string;
  isOnline: boolean;
  isGroup?: boolean;
  messages: Message[];
  currentUserId: string;
  isTyping?: boolean;
  onTyping?: () => void;
  onSendMessage: (content: string) => void;
  onSendAttachment?: (file: File, caption?: string) => void;
  onLoadMedia?: (id: string) => void;
  onRetry?: (id: string) => void;
  onLoadOlder?: () => void;
  loadingMore?: boolean;
  hasMore?: boolean;
  onBack?: () => void;
  showBackButton?: boolean;
  loading?: boolean;
}

export function ChatArea({
  chatName,
  chatAvatar,
  isOnline,
  isGroup,
  messages,
  currentUserId,
  isTyping,
  onTyping,
  onSendMessage,
  onSendAttachment,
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevScrollHeightRef = useRef<number | null>(null);
  const prevFirstIdRef = useRef<string | null>(null);
  const lastKnownIdRef = useRef<string | null>(null);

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

  const handleSend = () => {
    if (!newMessage.trim()) return;
    onSendMessage(newMessage);
    setNewMessage("");
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onSendAttachment) {
      onSendAttachment(file, newMessage.trim() || undefined);
      setNewMessage("");
    }
    e.target.value = "";
  };

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-border glass-panel">
        <div className="flex items-center gap-2.5">
          {showBackButton && (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onBack}
              className="p-1.5 rounded-full hover:bg-muted transition-colors md:hidden"
            >
              <ArrowLeft className="h-4 w-4 text-muted-foreground" />
            </motion.button>
          )}
          <Avatar className="h-9 w-9">
            <AvatarImage src={chatAvatar} />
            <AvatarFallback className="bg-gradient-to-br from-fagram-primary to-fagram-secondary text-primary-foreground font-semibold text-sm">
              {chatName.charAt(0)}
            </AvatarFallback>
          </Avatar>
          <div>
            <h2 className="font-semibold text-sm text-foreground">{chatName}</h2>
            <p className="text-xs text-muted-foreground">
              {isTyping ? (
                <span className="text-primary">typing...</span>
              ) : isOnline ? (
                <span className="text-fagram-online">online</span>
              ) : isGroup ? (
                "group"
              ) : (
                "last seen recently"
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="p-1.5 rounded-full hover:bg-muted transition-colors">
            <Phone className="h-4 w-4 text-muted-foreground" />
          </motion.button>
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="p-1.5 rounded-full hover:bg-muted transition-colors">
            <Video className="h-4 w-4 text-muted-foreground" />
          </motion.button>
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="p-1.5 rounded-full hover:bg-muted transition-colors">
            <MoreVertical className="h-4 w-4 text-muted-foreground" />
          </motion.button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-hide">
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
            />
          ))}
        </AnimatePresence>

        {isTyping && <TypingIndicator />}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t border-border glass-panel">
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFilePick}
            accept="image/*,video/*,application/pdf,.doc,.docx,.zip,.txt"
          />
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => fileInputRef.current?.click()}
            className="p-1.5 rounded-full hover:bg-muted transition-colors"
            title="Attach a file"
          >
            <Paperclip className="h-4 w-4 text-muted-foreground" />
          </motion.button>
          <div className="flex-1 relative">
            <Input
              placeholder="Type a message..."
              value={newMessage}
              onChange={(e) => {
                setNewMessage(e.target.value);
                if (e.target.value.trim()) onTyping?.();
              }}
              onKeyPress={handleKeyPress}
              className="pr-9 bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary rounded-full h-9 text-sm"
            />
            <button className="absolute right-3 top-1/2 -translate-y-1/2">
              <Smile className="h-4 w-4 text-muted-foreground hover:text-primary transition-colors" />
            </button>
          </div>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleSend}
            disabled={!newMessage.trim()}
            className={`p-2.5 rounded-full transition-all duration-200 ${
              newMessage.trim()
                ? "gradient-primary text-primary-foreground glow-primary"
                : "bg-muted text-muted-foreground"
            }`}
          >
            <AnimatePresence mode="wait">
              {newMessage.trim() ? (
                <motion.div key="send" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, rotate: 90 }}>
                  <Send className="h-4 w-4" />
                </motion.div>
              ) : (
                <motion.div key="mic" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                  <Mic className="h-4 w-4" />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.button>
        </div>
      </div>
    </div>
  );
}
