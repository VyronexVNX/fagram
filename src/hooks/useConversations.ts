import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

interface Conversation {
  id: string;
  name: string;
  avatar?: string;
  lastMessage: string;
  time: string;
  unreadCount: number;
  isOnline: boolean;
  isTyping: boolean;
  participantUserId?: string;
}

export function useConversations(userId: string | undefined) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchConversations = async () => {
    if (!userId) return;

    try {
      // Get all conversations for the current user
      const { data: participations, error: partError } = await supabase
        .from("conversation_participants")
        .select("conversation_id")
        .eq("user_id", userId);

      if (partError) throw partError;

      if (!participations || participations.length === 0) {
        setConversations([]);
        setIsLoading(false);
        return;
      }

      const conversationIds = participations.map((p) => p.conversation_id);

      // Fetch conversation details
      const { data: convData, error: convError } = await supabase
        .from("conversations")
        .select("*")
        .in("id", conversationIds);

      if (convError) throw convError;

      // Fetch other participants for each conversation
      const { data: allParticipants, error: allPartError } = await supabase
        .from("conversation_participants")
        .select("conversation_id, user_id")
        .in("conversation_id", conversationIds)
        .neq("user_id", userId);

      if (allPartError) throw allPartError;

      // Get profile info for other participants
      const otherUserIds = [...new Set(allParticipants?.map((p) => p.user_id) || [])];
      
      const profilesMap: Record<string, {
        display_name?: string | null;
        username?: string | null;
        avatar_url?: string | null;
        is_online?: boolean | null;
      }> = {};
      if (otherUserIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("*")
          .in("user_id", otherUserIds);

        profiles?.forEach((p) => {
          profilesMap[p.user_id] = p;
        });
      }

      // Get last message for each conversation
      const { data: lastMessages } = await supabase
        .from("messages")
        .select("*")
        .in("conversation_id", conversationIds)
        .order("created_at", { ascending: false });

      const lastMessageMap: Record<string, { content?: string | null; created_at?: string | null }> = {};
      lastMessages?.forEach((msg) => {
        if (!lastMessageMap[msg.conversation_id]) {
          lastMessageMap[msg.conversation_id] = msg;
        }
      });

      // Count unread messages
      const { data: unreadCounts } = await supabase
        .from("messages")
        .select("conversation_id")
        .in("conversation_id", conversationIds)
        .eq("is_read", false)
        .neq("sender_id", userId);

      const unreadMap: Record<string, number> = {};
      unreadCounts?.forEach((msg) => {
        unreadMap[msg.conversation_id] = (unreadMap[msg.conversation_id] || 0) + 1;
      });

      // Build conversation list
      const formattedConversations: Conversation[] = (convData || []).map((conv) => {
        const otherParticipant = allParticipants?.find((p) => p.conversation_id === conv.id);
        const otherProfile = otherParticipant ? profilesMap[otherParticipant.user_id] : null;
        const lastMsg = lastMessageMap[conv.id];

        return {
          id: conv.id,
          name: otherProfile?.display_name || otherProfile?.username || conv.name || "Unknown",
          avatar: otherProfile?.avatar_url || undefined,
          lastMessage: lastMsg?.content || "No messages yet",
          time: lastMsg ? formatTime(new Date(lastMsg.created_at)) : "",
          unreadCount: unreadMap[conv.id] || 0,
          isOnline: otherProfile?.is_online || false,
          isTyping: false,
          participantUserId: otherParticipant?.user_id,
        };
      });

      // Sort by last message time
      formattedConversations.sort((a, b) => {
        const timeA = lastMessageMap[a.id]?.created_at || "";
        const timeB = lastMessageMap[b.id]?.created_at || "";
        return timeB.localeCompare(timeA);
      });

      setConversations(formattedConversations);
    } catch (error) {
      console.error("Error fetching conversations:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchConversations();

    // Subscribe to new messages to update conversations
    const channel = supabase
      .channel("conversations-updates")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
        },
        () => {
          fetchConversations();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "conversation_participants",
        },
        () => {
          fetchConversations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return {
    conversations,
    isLoading,
    refetch: fetchConversations,
  };
}

function formatTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } else if (diffDays === 1) {
    return "Yesterday";
  } else if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: "short" });
  } else {
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  }
}
