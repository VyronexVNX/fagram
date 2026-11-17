import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, X, MessageCirclePlus, Loader2, UserPlus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Profile {
  id: string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  is_online: boolean;
}

interface NewChatDialogProps {
  currentUserId: string;
  onConversationCreated: (conversationId: string) => void;
}

export function NewChatDialog({ currentUserId, onConversationCreated }: NewChatDialogProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [users, setUsers] = useState<Profile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      setUsers([]);
      return;
    }

    const searchUsers = async () => {
      if (searchQuery.length < 2) {
        setUsers([]);
        return;
      }

      setIsLoading(true);
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .neq("user_id", currentUserId)
          .or(`username.ilike.%${searchQuery}%,display_name.ilike.%${searchQuery}%`)
          .limit(10);

        if (error) throw error;
        setUsers(data || []);
      } catch (error) {
        console.error("Error searching users:", error);
        toast.error("Failed to search users");
      } finally {
        setIsLoading(false);
      }
    };

    const debounce = setTimeout(searchUsers, 300);
    return () => clearTimeout(debounce);
  }, [searchQuery, open, currentUserId]);

  const handleStartConversation = async (targetUser: Profile) => {
    setIsCreating(targetUser.user_id);
    try {
      // Check if conversation already exists between these users
      const { data: existingParticipants } = await supabase
        .from("conversation_participants")
        .select("conversation_id")
        .eq("user_id", currentUserId);

      if (existingParticipants && existingParticipants.length > 0) {
        const conversationIds = existingParticipants.map(p => p.conversation_id);
        
        const { data: sharedConversation } = await supabase
          .from("conversation_participants")
          .select("conversation_id")
          .eq("user_id", targetUser.user_id)
          .in("conversation_id", conversationIds);

        if (sharedConversation && sharedConversation.length > 0) {
          // Conversation exists, navigate to it
          onConversationCreated(sharedConversation[0].conversation_id);
          setOpen(false);
          toast.success(`Chat with ${targetUser.display_name || targetUser.username} opened!`);
          return;
        }
      }

      // Create new conversation
      const { data: newConversation, error: convError } = await supabase
        .from("conversations")
        .insert({
          name: targetUser.display_name || targetUser.username,
          is_group: false,
          created_by: currentUserId,
        })
        .select()
        .single();

      if (convError) throw convError;

      // Add both participants
      const { error: partError } = await supabase
        .from("conversation_participants")
        .insert([
          { conversation_id: newConversation.id, user_id: currentUserId },
          { conversation_id: newConversation.id, user_id: targetUser.user_id },
        ]);

      if (partError) throw partError;

      onConversationCreated(newConversation.id);
      setOpen(false);
      toast.success(`Started chat with ${targetUser.display_name || targetUser.username}!`);
    } catch (error: any) {
      console.error("Error creating conversation:", error);
      toast.error("Failed to start conversation");
    } finally {
      setIsCreating(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="p-2 rounded-full hover:bg-muted transition-colors"
          title="New chat"
        >
          <MessageCirclePlus className="h-5 w-5 text-muted-foreground" />
        </motion.button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md glass-panel border-border">
        <DialogHeader>
          <DialogTitle className="font-display text-lg gradient-text">Start New Chat</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search users by username..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-primary"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2"
              >
                <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
              </button>
            )}
          </div>

          <div className="min-h-[180px] max-h-[280px] overflow-y-auto scrollbar-hide">
            {isLoading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-5 w-5 text-primary animate-spin" />
              </div>
            ) : searchQuery.length < 2 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <UserPlus className="h-8 w-8 text-muted-foreground/50 mb-2" />
                <p className="text-muted-foreground text-xs">
                  Type at least 2 characters to search for users
                </p>
              </div>
            ) : users.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <p className="text-muted-foreground text-sm">No users found</p>
              </div>
            ) : (
              <AnimatePresence mode="popLayout">
                {users.map((user, index) => (
                  <motion.button
                    key={user.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ delay: index * 0.05 }}
                    onClick={() => handleStartConversation(user)}
                    disabled={isCreating === user.user_id}
                    className="flex items-center gap-2.5 w-full p-2.5 rounded-xl hover:bg-muted/50 transition-colors disabled:opacity-50"
                  >
                    <div className="relative">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={user.avatar_url || undefined} />
                        <AvatarFallback className="bg-gradient-to-br from-fagram-primary to-fagram-secondary text-primary-foreground font-semibold text-sm">
                          {(user.display_name || user.username).charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      {user.is_online && (
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-fagram-online border-2 border-card" />
                      )}
                    </div>
                    <div className="flex-1 text-left">
                      <p className="font-semibold text-sm text-foreground">
                        {user.display_name || user.username}
                      </p>
                      <p className="text-xs text-muted-foreground">@{user.username}</p>
                    </div>
                    {isCreating === user.user_id ? (
                      <Loader2 className="h-4 w-4 text-primary animate-spin" />
                    ) : (
                      <MessageCirclePlus className="h-4 w-4 text-primary" />
                    )}
                  </motion.button>
                ))}
              </AnimatePresence>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
