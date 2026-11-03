import { useMemo, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { LogOut, Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { FagramLogo } from "@/components/FagramLogo";
import { ChatArea } from "@/components/chat/ChatArea";
import { EmptyChat } from "@/components/chat/EmptyChat";
import { AuthPage } from "@/components/auth/AuthPage";
import { useTelegram } from "@/hooks/useTelegram";
import { useDialogs } from "@/hooks/useDialogs";
import { useChatMessages } from "@/hooks/useChatMessages";
import { useDesktopNotifications } from "@/hooks/useDesktopNotifications";
import type { DialogItem } from "@/lib/telegram/dialogs";

function formatTime(d: Date | null): string {
  if (!d) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

const Index = () => {
  const { status, me, error, refresh, signOut } = useTelegram();
  const signedIn = status === "signed_in";
  const { dialogs, loading: dialogsLoading } = useDialogs(signedIn);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const selected: DialogItem | undefined = useMemo(
    () => dialogs.find((d) => d.id === selectedId),
    [dialogs, selectedId]
  );

  const {
    messages,
    send,
    sendAttachment,
    sendVoice,
    edit,
    remove,
    react,
    retryFailed,
    loadMedia,
    loadOlder,
    loadingMore,
    hasMore,
    loading: msgsLoading,
    peerTyping,
    notifyTyping,
  } = useChatMessages(selected?.peer ?? null);

  useDesktopNotifications({ enabled: signedIn, activePeerId: selectedId });

  if (status === "loading") {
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
          <p className="text-muted-foreground font-medium">Connecting to Telegram…</p>
        </motion.div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="glass-panel rounded-2xl p-6 max-w-sm text-center">
          <FagramLogo size="lg" showGlow />
          <p className="mt-4 text-sm text-destructive">{error}</p>
          <button
            onClick={refresh}
            className="mt-4 text-sm text-primary underline"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!signedIn) {
    return <AuthPage onSignedIn={refresh} backendNotice={error} />;
  }

  const filtered = dialogs.filter((d) =>
    d.name.toLowerCase().includes(search.toLowerCase())
  );

  const currentUserId = String(me?.id ?? "");

  const chatMessages = messages.map((m) => ({
    ...m,
    senderId: m.out ? currentUserId : m.senderId,
  }));

  const Sidebar = (
    <div className="flex h-full flex-col bg-card border-r border-border">
      <div className="flex items-center justify-between p-3 border-b border-border">
        <h1 className="flex items-center">
          <FagramLogo size="sm" />
        </h1>
        <div className="flex items-center gap-2">
          {me && (
            <span className="text-xs text-muted-foreground truncate max-w-[120px]">
              {me.firstName || me.username}
            </span>
          )}
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={signOut}
            className="p-1.5 rounded-full hover:bg-muted transition-colors"
            title="Sign out of Telegram"
          >
            <LogOut className="h-4 w-4 text-muted-foreground" />
          </motion.button>
        </div>
      </div>

      <div className="px-3 py-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search chats..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary h-9 text-sm"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide">
        {dialogsLoading && dialogs.length === 0 ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 text-primary animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center px-4">
            <p className="text-muted-foreground text-xs">
              {search ? "No chats found" : "No conversations yet"}
            </p>
          </div>
        ) : (
          filtered.map((chat) => (
            <div
              key={chat.id}
              onClick={() => setSelectedId(chat.id)}
              className={`flex items-center gap-2.5 p-2.5 mx-2 rounded-xl cursor-pointer transition-all duration-200 ${
                selectedId === chat.id
                  ? "bg-primary/10 border border-primary/20"
                  : "hover:bg-muted/50"
              }`}
            >
              <div className="relative">
                <Avatar className="h-10 w-10">
                  <AvatarImage src={chat.avatarUrl} />
                  <AvatarFallback className="bg-gradient-to-br from-fagram-primary to-fagram-secondary text-primary-foreground font-semibold text-sm">
                    {chat.name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {chat.isOnline && (
                  <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-fagram-online border-2 border-card" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-foreground truncate">
                    {chat.name}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {formatTime(chat.lastMessageDate)}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-0.5">
                  <span className="text-xs text-muted-foreground truncate">
                    {chat.lastMessage}
                  </span>
                  {chat.unreadCount > 0 && (
                    <Badge className="gradient-primary text-primary-foreground text-[10px] h-4 min-w-4 flex items-center justify-center rounded-full border-0">
                      {chat.unreadCount}
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );

  const ChatPane = selected ? (
    <ChatArea
      key={selected.id}
      chatName={selected.name}
      chatAvatar={selected.avatarUrl}
      isOnline={selected.isOnline}
      isGroup={selected.isGroup || selected.isChannel}
      messages={chatMessages}
      currentUserId={currentUserId}
      isTyping={peerTyping}
      onTyping={notifyTyping}
      onSendMessage={send}
      onSendAttachment={sendAttachment}
      onSendVoice={sendVoice}
      onEditMessage={edit}
      onDeleteMessage={remove}
      onReact={react}
      onLoadMedia={loadMedia}
      onRetry={retryFailed}
      onLoadOlder={loadOlder}
      loadingMore={loadingMore}
      hasMore={hasMore}
      onBack={() => setSelectedId(null)}
      showBackButton={isMobile}
      loading={msgsLoading}
    />
  ) : (
    <EmptyChat />
  );

  if (isMobile) {
    return (
      <div className="h-screen bg-background">
        {selected ? ChatPane : Sidebar}
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background">
      <motion.div
        initial={{ x: -100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="w-80 xl:w-96 flex-shrink-0"
      >
        {Sidebar}
      </motion.div>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.2 }}
        className="flex-1"
      >
        {ChatPane}
      </motion.div>
    </div>
  );
};

export default Index;
