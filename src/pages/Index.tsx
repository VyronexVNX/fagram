import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { FagramLogo } from "@/components/FagramLogo";
import { AuthPage } from "@/components/auth/AuthPage";
import { AiAssistantPage } from "@/components/app/AiAssistantPage";
import { BrowserPage } from "@/components/app/BrowserPage";
import { ChatList } from "@/components/app/ChatList";
import { MobileNavigation, NavigationRail, type AppSection } from "@/components/app/Navigation";
import { ProfilePage } from "@/components/app/ProfilePage";
import { PeerProfileDialog } from "@/components/app/PeerProfileDialog";
import { SettingsPage } from "@/components/app/SettingsPage";
import { StoriesPage } from "@/components/app/StoriesPage";
import { WalletPage } from "@/components/app/WalletPage";
import { ChatArea } from "@/components/chat/ChatArea";
import { EmptyChat } from "@/components/chat/EmptyChat";
import { useChatMessages } from "@/hooks/useChatMessages";
import { useDialogs } from "@/hooks/useDialogs";
import { useDialogPhotos } from "@/hooks/useDialogPhotos";
import { useTelegram } from "@/hooks/useTelegram";
import { isNativeApp } from "@/lib/api";
import { getPeerProfile, setEmojiStatus, setProfileEmoji } from "@/lib/telegram/dialogs";
import { disableWebPush, enableWebPush, getWebPushEnabled } from "@/lib/web-push";

const Index = () => {
  const { status, me, error, refresh, signOut } = useTelegram();
  const signedIn = status === "signed_in";
  const queryClient = useQueryClient();
  const accountId = signedIn ? String(me?.id || "") : "";
  const [activeSection, setActiveSection] = useState<AppSection>("messages");
  const nativeApp = isNativeApp();
  const pushQuery = useQuery({
    queryKey: ["web-push-subscription", accountId],
    queryFn: getWebPushEnabled,
    enabled: !!accountId && activeSection === "settings" && !nativeApp,
    staleTime: 30_000,
    retry: false,
  });
  const notificationsEnabled = pushQuery.data === true;
  const [notificationsBusy, setNotificationsBusy] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const { data: accountProfile, isLoading: profileLoading, isError: profileError } = useQuery({
    queryKey: ["telegram-profile", accountId, "self"],
    queryFn: () => getPeerProfile(),
    enabled: !!accountId,
    staleTime: 60_000,
    retry: false,
  });
  const { dialogs: rawDialogs, loading: dialogsLoading, error: dialogsError, refresh: refreshDialogs } = useDialogs(signedIn);
  const dialogs = useDialogPhotos(rawDialogs, accountId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const selected = useMemo(() => dialogs.find((dialog) => dialog.id === selectedId), [dialogs, selectedId]);
  const {
    messages,
    send,
    sendAttachment,
    sendVoice,
    sendSticker,
    sendCustomEmoji,
    sendGif,
    edit,
    remove,
    react,
    retryFailed,
    loadMedia,
    loadOlder,
    loadingMore,
    hasMore,
    loading: messagesLoading,
    peerTyping,
    notifyTyping,
  } = useChatMessages(activeSection === "messages" ? selected?.peer ?? null : null);

  async function handleNotificationsChange(enabled: boolean) {
    setNotificationsBusy(true);
    setNotificationsError(null);
    try {
      if (enabled) await enableWebPush();
      else await disableWebPush();
      const result = await pushQuery.refetch();
      if (enabled && result.data !== true) throw new Error("The push subscription could not be confirmed.");
    } catch (error) {
      setNotificationsError(error instanceof Error ? error.message : "Web Push is temporarily unavailable.");
      await pushQuery.refetch();
    } finally {
      setNotificationsBusy(false);
    }
  }

  function changeSection(section: AppSection) {
    setActiveSection(section);
    if (isMobile) setSelectedId(null);
  }

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-6">
          <FagramLogo size="lg" />
          <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">Connecting to Telegram…</p>
        </motion.div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm rounded-2xl border border-border p-6 text-center">
          <FagramLogo size="md" />
          <p className="mt-4 text-sm text-destructive">{error}</p>
          <button type="button" onClick={refresh} className="mt-4 text-sm text-foreground underline underline-offset-4">
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!signedIn) return <AuthPage onSignedIn={refresh} onRetry={() => void refresh()} backendNotice={error} />;

  const currentUserId = String(me?.id ?? "");
  const chatMessages = messages.map((message) => ({
    ...message,
    senderId: message.out ? currentUserId : message.senderId,
  }));
  const sidebar = (
    <ChatList
      dialogs={dialogs}
      loading={dialogsLoading}
      error={dialogsError}
      selectedId={selectedId}
      onSelect={setSelectedId}
      user={me}
      onRetry={() => void refreshDialogs()}
      onOpenStories={() => changeSection("stories")}
    />
  );
  const chatPane = selected ? (
    <ChatArea
      key={selected.id}
      chatName={selected.name}
      chatAvatar={selected.avatarUrl}
      isOnline={selected.isOnline}
      isGroup={selected.isGroup || selected.isChannel}
      chatKind={selected.isChannel ? "channel" : selected.isGroup ? "group" : "user"}
      peer={selected.peer}
      onOpenProfile={() => setProfileOpen(true)}
      messages={chatMessages}
      currentUserId={currentUserId}
      isTyping={peerTyping}
      onTyping={notifyTyping}
      onSendMessage={send}
      onSendAttachment={sendAttachment}
      onSendVoice={sendVoice}
      onSendSticker={sendSticker}
      onSendCustomEmoji={sendCustomEmoji}
      onSendGif={sendGif}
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
      loading={messagesLoading}
    />
  ) : (
    <EmptyChat />
  );

  function renderSection() {
    switch (activeSection) {
      case "ai":
        return <AiAssistantPage />;
      case "stories":
        return <StoriesPage />;
      case "wallet":
        return <WalletPage />;
      case "browser":
        return <BrowserPage />;
      case "profile":
        return (
          <ProfilePage
            user={{ ...me, ...accountProfile }}
            loading={profileLoading}
            error={profileError}
            onSetEmojiStatus={setEmojiStatus}
            onSetProfileEmoji={setProfileEmoji}
            onOpenSettings={() => changeSection("settings")}
          />
        );
      case "settings":
        return (
          <SettingsPage
            accountId={accountId}
            notificationsEnabled={notificationsEnabled}
            notificationsAvailable={!nativeApp}
            notificationsBusy={notificationsBusy || pushQuery.isFetching}
            notificationsError={notificationsError}
            onNotificationsChange={handleNotificationsChange}
            onSignOut={() => {
              void disableWebPush().catch(() => {});
              queryClient.removeQueries({ queryKey: ["telegram-dialog-photos"] });
              queryClient.removeQueries({ queryKey: ["telegram-profile"] });
              queryClient.removeQueries({ queryKey: ["telegram-config"] });
              void signOut();
            }}
          />
        );
      case "messages":
      default:
        return isMobile ? (selected ? chatPane : sidebar) : (
          <div className="flex h-full min-h-0 w-full">
            <div className="h-full w-80 shrink-0 xl:w-[360px]">{sidebar}</div>
            <div className="min-w-0 flex-1">{chatPane}</div>
          </div>
        );
    }
  }

  return (
    <div className="flex h-dvh min-h-0 w-full overflow-hidden bg-background text-foreground">
      {!isMobile && <NavigationRail activeSection={activeSection} onSectionChange={changeSection} user={{ ...me, ...accountProfile }} />}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1">{renderSection()}</main>
        {isMobile && (activeSection !== "messages" || !selected) && (
          <MobileNavigation activeSection={activeSection} onSectionChange={changeSection} />
        )}
      </div>
      {selected && <PeerProfileDialog key={selected.id} dialog={selected} accountId={accountId} open={profileOpen} onOpenChange={setProfileOpen} />}
    </div>
  );
};

export default Index;
