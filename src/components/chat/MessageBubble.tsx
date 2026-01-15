import { motion } from "framer-motion";
import { Check, CheckCheck } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { format } from "date-fns";

interface Message {
  id: string;
  content: string;
  senderId: string;
  timestamp: Date;
  isRead: boolean;
}

interface MessageBubbleProps {
  message: Message;
  isSent: boolean;
  showAvatar: boolean;
  chatAvatar?: string;
  chatName: string;
}

export function MessageBubble({ message, isSent, showAvatar, chatAvatar, chatName }: MessageBubbleProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={`flex items-end gap-2 ${isSent ? "justify-end" : "justify-start"}`}
    >
      {!isSent && showAvatar && (
        <Avatar className="h-8 w-8">
          <AvatarImage src={chatAvatar} />
          <AvatarFallback className="bg-gradient-to-br from-fagram-primary to-fagram-secondary text-primary-foreground text-xs font-semibold">
            {chatName.charAt(0)}
          </AvatarFallback>
        </Avatar>
      )}
      {!isSent && !showAvatar && <div className="w-8" />}
      
      <div
        className={`max-w-[70%] px-4 py-2.5 ${
          isSent ? "message-bubble-sent text-primary-foreground" : "message-bubble-received text-foreground"
        }`}
      >
        <p className="text-[15px] leading-relaxed break-words">{message.content}</p>
        <div className={`flex items-center gap-1 mt-1 ${isSent ? "justify-end" : "justify-start"}`}>
          <span className={`text-[11px] ${isSent ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
            {format(message.timestamp, "HH:mm")}
          </span>
          {isSent && (
            message.isRead ? (
              <CheckCheck className="h-3.5 w-3.5 text-primary-foreground/70" />
            ) : (
              <Check className="h-3.5 w-3.5 text-primary-foreground/70" />
            )
          )}
        </div>
      </div>
    </motion.div>
  );
}
