import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { ChatArea } from "@/components/chat/ChatArea";
import { EmptyChat } from "@/components/chat/EmptyChat";
import { AuthPage } from "@/components/auth/AuthPage";
import { useAuth } from "@/hooks/useAuth";
import { useConversations } from "@/hooks/useConversations";
import { useMessages } from "@/hooks/useMessages";
import { Loader2 } from "lucide-react";

const Index = () => {
  const { user, isLoading: authLoading, signOut } = useAuth();
  const { conversations, isLoading: conversationsLoading } = useConversations(user?.id);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const { messages, sendMessage } = useMessages(selectedChatId);
  const [isMobileView, setIsMobileView] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  if (authLoading) {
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

  const selectedChat = conversations.find((chat) => chat.id === selectedChatId);

  const handleSendMessage = (content: string) => {
    if (!selectedChatId || !user) return;
    sendMessage(content, user.id);
  };

  const handleSelectChat = (id: string) => {
    setSelectedChatId(id);
  };

  const handleConversationCreated = (conversationId: string) => {
    setSelectedChatId(conversationId);
  };

  const handleBack = () => {
    setSelectedChatId(null);
  };

  const currentUser = {
    displayName: user.email?.split("@")[0] || "User",
    userId: user.id,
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
            messages={messages}
            currentUserId={user.id}
            isTyping={selectedChat.isTyping}
            onSendMessage={handleSendMessage}
            onBack={handleBack}
            showBackButton
          />
        ) : (
          <ChatSidebar
            chats={conversations}
            selectedChatId={selectedChatId}
            onSelectChat={handleSelectChat}
            currentUser={currentUser}
            onConversationCreated={handleConversationCreated}
            onSignOut={signOut}
            isLoading={conversationsLoading}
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
          chats={conversations}
          selectedChatId={selectedChatId}
          onSelectChat={handleSelectChat}
          currentUser={currentUser}
          onConversationCreated={handleConversationCreated}
          onSignOut={signOut}
          isLoading={conversationsLoading}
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
            messages={messages}
            currentUserId={user.id}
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
