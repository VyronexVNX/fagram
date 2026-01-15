import { useState } from "react";
import { motion } from "framer-motion";
import { Search, Settings, Users, ChevronDown, LogOut, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { NewChatDialog } from "./NewChatDialog";

interface Chat {
  id: string;
  name: string;
  avatar?: string;
  lastMessage: string;
  time: string;
  unreadCount: number;
  isOnline: boolean;
  isTyping?: boolean;
}

interface ChatSidebarProps {
  chats: Chat[];
  selectedChatId: string | null;
  onSelectChat: (id: string) => void;
  currentUser: { displayName: string; avatar?: string; userId: string } | null;
  onConversationCreated: (conversationId: string) => void;
  onSignOut: () => void;
  isLoading?: boolean;
}

export function ChatSidebar({ 
  chats, 
  selectedChatId, 
  onSelectChat, 
  currentUser, 
  onConversationCreated,
  onSignOut,
  isLoading 
}: ChatSidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredChats = chats.filter((chat) =>
    chat.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex h-full flex-col bg-card border-r border-border">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10 ring-2 ring-primary/20">
            <AvatarImage src={currentUser?.avatar} />
            <AvatarFallback className="gradient-primary text-primary-foreground font-semibold">
              {currentUser?.displayName?.charAt(0) || "F"}
            </AvatarFallback>
          </Avatar>
          <div>
            <h1 className="font-display text-lg font-bold gradient-text">Fagram</h1>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {currentUser?.userId && (
            <NewChatDialog 
              currentUserId={currentUser.userId} 
              onConversationCreated={onConversationCreated} 
            />
          )}
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onSignOut}
            className="p-2 rounded-full hover:bg-muted transition-colors"
            title="Sign out"
          >
            <LogOut className="h-5 w-5 text-muted-foreground" />
          </motion.button>
        </div>
      </div>

      {/* Search */}
      <div className="p-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search chats..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary"
          />
        </div>
      </div>

      {/* Chat filters */}
      <div className="flex items-center gap-2 px-3 pb-2">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-full gradient-primary text-primary-foreground"
        >
          All
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-full bg-muted text-muted-foreground hover:bg-muted/80"
        >
          <Users className="h-3.5 w-3.5" />
          Groups
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-full bg-muted text-muted-foreground hover:bg-muted/80"
        >
          Unread
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.button>
      </div>

      {/* Chat list */}
      <div className="flex-1 overflow-y-auto scrollbar-hide">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
          </div>
        ) : filteredChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center px-4">
            <p className="text-muted-foreground text-sm">
              {searchQuery ? "No chats found" : "No conversations yet"}
            </p>
            <p className="text-muted-foreground/70 text-xs mt-1">
              {!searchQuery && "Click the + button to start a new chat"}
            </p>
          </div>
        ) : (
          filteredChats.map((chat, index) => (
            <motion.div
              key={chat.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              onClick={() => onSelectChat(chat.id)}
              className={`flex items-center gap-3 p-3 mx-2 rounded-xl cursor-pointer transition-all duration-200 ${
                selectedChatId === chat.id
                  ? "bg-primary/10 border border-primary/20"
                  : "hover:bg-muted/50"
              }`}
            >
              <div className="relative">
                <Avatar className="h-12 w-12">
                  <AvatarImage src={chat.avatar} />
                  <AvatarFallback className="bg-gradient-to-br from-fagram-primary to-fagram-secondary text-primary-foreground font-semibold">
                    {chat.name.charAt(0)}
                  </AvatarFallback>
                </Avatar>
                {chat.isOnline && (
                  <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full bg-fagram-online border-2 border-card" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground truncate">{chat.name}</span>
                  <span className="text-xs text-muted-foreground">{chat.time}</span>
                </div>
                <div className="flex items-center justify-between mt-0.5">
                  {chat.isTyping ? (
                    <span className="text-sm text-primary italic">typing...</span>
                  ) : (
                    <span className="text-sm text-muted-foreground truncate">{chat.lastMessage}</span>
                  )}
                  {chat.unreadCount > 0 && (
                    <Badge className="gradient-primary text-primary-foreground text-xs h-5 min-w-5 flex items-center justify-center rounded-full border-0">
                      {chat.unreadCount}
                    </Badge>
                  )}
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
