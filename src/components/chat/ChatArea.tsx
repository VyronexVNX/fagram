import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Phone, Video, MoreVertical, Smile, Paperclip, Mic, Send, ArrowLeft } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { MessageBubble } from "./MessageBubble";
import { TypingIndicator } from "./TypingIndicator";

interface Message {
  id: string;
  content: string;
  senderId: string;
  timestamp: Date;
  isRead: boolean;
}

interface ChatAreaProps {
  chatName: string;
  chatAvatar?: string;
  isOnline: boolean;
  messages: Message[];
  currentUserId: string;
  isTyping?: boolean;
  onTyping?: () => void;
  onSendMessage: (content: string) => void;
  onBack?: () => void;
  showBackButton?: boolean;
  loading?: boolean;
}

export function ChatArea({
  chatName,
  chatAvatar,
  isOnline,
  messages,
  currentUserId,
  isTyping,
  onTyping,
  onSendMessage,
  onBack,
  showBackButton = false,
  loading = false,
}: ChatAreaProps) {
  const [newMessage, setNewMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!newMessage.trim()) return;
    
    setIsSending(true);
    onSendMessage(newMessage);
    setNewMessage("");
    
    setTimeout(() => setIsSending(false), 300);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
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
              ) : (
                "last seen recently"
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="p-1.5 rounded-full hover:bg-muted transition-colors"
          >
            <Phone className="h-4 w-4 text-muted-foreground" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="p-1.5 rounded-full hover:bg-muted transition-colors"
          >
            <Video className="h-4 w-4 text-muted-foreground" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="p-1.5 rounded-full hover:bg-muted transition-colors"
          >
            <MoreVertical className="h-4 w-4 text-muted-foreground" />
          </motion.button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-hide">
        <AnimatePresence mode="popLayout">
          {messages.map((message, index) => (
            <MessageBubble
              key={message.id}
              message={message}
              isSent={message.senderId === currentUserId}
              showAvatar={
                index === 0 || messages[index - 1]?.senderId !== message.senderId
              }
              chatAvatar={chatAvatar}
              chatName={chatName}
            />
          ))}
        </AnimatePresence>
        
        {isTyping && <TypingIndicator />}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t border-border glass-panel">
        <div className="flex items-center gap-2">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="p-1.5 rounded-full hover:bg-muted transition-colors"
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
                <motion.div
                  key="send"
                  initial={{ scale: 0, rotate: -90 }}
                  animate={{ scale: 1, rotate: 0 }}
                  exit={{ scale: 0, rotate: 90 }}
                >
                  <Send className="h-4 w-4" />
                </motion.div>
              ) : (
                <motion.div
                  key="mic"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                >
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
