import { motion } from "framer-motion";
import { MessageCircle } from "lucide-react";

export function EmptyChat() {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-background p-8">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 20 }}
        className="flex flex-col items-center text-center"
      >
        <div className="relative mb-6">
          <div className="absolute inset-0 gradient-primary rounded-full blur-2xl opacity-30" />
          <div className="relative gradient-primary p-6 rounded-full glow-primary">
            <MessageCircle className="h-12 w-12 text-primary-foreground" />
          </div>
        </div>
        <h2 className="font-display text-2xl font-bold gradient-text mb-2">
          Welcome to Fagram
        </h2>
        <p className="text-muted-foreground max-w-sm">
          Select a chat to start messaging or create a new conversation to connect with friends.
        </p>
      </motion.div>
    </div>
  );
}
