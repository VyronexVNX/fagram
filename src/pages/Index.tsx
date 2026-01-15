import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { ChatArea } from "@/components/chat/ChatArea";
import { EmptyChat } from "@/components/chat/EmptyChat";
import { AuthPage } from "@/components/auth/AuthPage";
import { useAuth } from "@/hooks/useAuth";
import { Loader2 } from "lucide-react";

// Demo data for showcasing the UI
const demoChats = [
  {
    id: "1",
    name: "Alex Johnson",
    avatar: undefined as string | undefined,
    lastMessage: "That sounds great! Let me know when you're free 🎉",
    time: "2:34 PM",
    unreadCount: 3,
    isOnline: true,
    isTyping: true,
  },
  {
    id: "2",
    name: "Design Team",
    avatar: undefined as string | undefined,
    lastMessage: "Sarah: The new mockups are ready for review",
    time: "1:22 PM",
    unreadCount: 12,
    isOnline: false,
    isTyping: false,
  },
  {
    id: "3",
    name: "Emma Wilson",
    avatar: undefined as string | undefined,
    lastMessage: "Thanks for the help yesterday!",
    time: "12:45 PM",
    unreadCount: 0,
    isOnline: true,
    isTyping: false,
  },
  {
    id: "4",
    name: "Tech News Channel",
    avatar: undefined as string | undefined,
    lastMessage: "🚀 Breaking: AI breakthrough announced...",
    time: "11:30 AM",
    unreadCount: 5,
    isOnline: false,
    isTyping: false,
  },
  {
    id: "5",
    name: "Michael Chen",
    avatar: undefined as string | undefined,
    lastMessage: "See you at the meeting tomorrow!",
    time: "Yesterday",
    unreadCount: 0,
    isOnline: false,
    isTyping: false,
  },
  {
    id: "6",
    name: "Coffee Lovers ☕",
    avatar: undefined as string | undefined,
    lastMessage: "James: Anyone tried that new café downtown?",
    time: "Yesterday",
    unreadCount: 0,
    isOnline: false,
    isTyping: false,
  },
];

const demoMessages: Record<string, any[]> = {
  "1": [
    { id: "m1", content: "Hey! How are you doing?", senderId: "other", timestamp: new Date(Date.now() - 3600000), isRead: true },
    { id: "m2", content: "I'm doing great! Just finished that project we talked about 💪", senderId: "me", timestamp: new Date(Date.now() - 3000000), isRead: true },
    { id: "m3", content: "That's awesome! Can't wait to see it", senderId: "other", timestamp: new Date(Date.now() - 2400000), isRead: true },
    { id: "m4", content: "I'll send you the link soon", senderId: "me", timestamp: new Date(Date.now() - 1800000), isRead: true },
    { id: "m5", content: "Perfect! Want to grab coffee and discuss?", senderId: "other", timestamp: new Date(Date.now() - 1200000), isRead: true },
    { id: "m6", content: "That sounds great! Let me know when you're free 🎉", senderId: "other", timestamp: new Date(Date.now() - 600000), isRead: false },
  ],
  "2": [
    { id: "m1", content: "Team, I've updated the design system", senderId: "other", timestamp: new Date(Date.now() - 7200000), isRead: true },
    { id: "m2", content: "Great work! The new colors look amazing", senderId: "me", timestamp: new Date(Date.now() - 5400000), isRead: true },
    { id: "m3", content: "The new mockups are ready for review", senderId: "other", timestamp: new Date(Date.now() - 3600000), isRead: false },
  ],
  "3": [
    { id: "m1", content: "Thanks for the help yesterday!", senderId: "other", timestamp: new Date(Date.now() - 86400000), isRead: true },
    { id: "m2", content: "Anytime! Let me know if you need anything else 😊", senderId: "me", timestamp: new Date(Date.now() - 82800000), isRead: true },
  ],
};

const Index = () => {
  const { user, isLoading } = useAuth();
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [localMessages, setLocalMessages] = useState<Record<string, any[]>>(demoMessages);
  const [isMobileView, setIsMobileView] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center gap-4"
        >
          <div className="relative">
            <div className="absolute inset-0 gradient-primary rounded-full blur-xl opacity-40 animate-pulse" />
            <Loader2 className="h-12 w-12 text-primary animate-spin relative" />
          </div>
          <p className="text-muted-foreground font-medium">Loading Fagram...</p>
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const selectedChat = demoChats.find((chat) => chat.id === selectedChatId);
  const currentMessages = selectedChatId ? localMessages[selectedChatId] || [] : [];

  const handleSendMessage = (content: string) => {
    if (!selectedChatId) return;
    
    const newMessage = {
      id: `m${Date.now()}`,
      content,
      senderId: "me",
      timestamp: new Date(),
      isRead: false,
    };

    setLocalMessages((prev) => ({
      ...prev,
      [selectedChatId]: [...(prev[selectedChatId] || []), newMessage],
    }));
  };

  const handleSelectChat = (id: string) => {
    setSelectedChatId(id);
  };

  const handleBack = () => {
    setSelectedChatId(null);
  };

  // Mobile view: show either sidebar or chat
  if (isMobileView) {
    return (
      <div className="h-screen bg-background">
        {selectedChatId && selectedChat ? (
          <ChatArea
            chatName={selectedChat.name}
            chatAvatar={selectedChat.avatar}
            isOnline={selectedChat.isOnline}
            messages={currentMessages}
            currentUserId="me"
            isTyping={selectedChat.isTyping}
            onSendMessage={handleSendMessage}
            onBack={handleBack}
            showBackButton
          />
        ) : (
          <ChatSidebar
            chats={demoChats}
            selectedChatId={selectedChatId}
            onSelectChat={handleSelectChat}
            currentUser={{ displayName: user.email?.split("@")[0] || "User" }}
          />
        )}
      </div>
    );
  }

  // Desktop view: show both sidebar and chat
  return (
    <div className="flex h-screen bg-background">
      <motion.div
        initial={{ x: -100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="w-80 xl:w-96 flex-shrink-0"
      >
        <ChatSidebar
          chats={demoChats}
          selectedChatId={selectedChatId}
          onSelectChat={handleSelectChat}
          currentUser={{ displayName: user.email?.split("@")[0] || "User" }}
        />
      </motion.div>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.2 }}
        className="flex-1"
      >
        {selectedChat ? (
          <ChatArea
            chatName={selectedChat.name}
            chatAvatar={selectedChat.avatar}
            isOnline={selectedChat.isOnline}
            messages={currentMessages}
            currentUserId="me"
            isTyping={selectedChat.isTyping}
            onSendMessage={handleSendMessage}
          />
        ) : (
          <EmptyChat />
        )}
      </motion.div>
    </div>
  );
};

export default Index;
