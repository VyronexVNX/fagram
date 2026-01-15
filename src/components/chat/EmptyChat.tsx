import { motion } from "framer-motion";
import { FagramLogo } from "@/components/FagramLogo";

export function EmptyChat() {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-background p-6">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 20 }}
        className="flex flex-col items-center text-center"
      >
        <div className="mb-4">
          <FagramLogo size="lg" showGlow />
        </div>
        <h2 className="font-display text-xl font-bold gradient-text mb-1.5">
          Welcome to Fagram
        </h2>
        <p className="text-sm text-muted-foreground max-w-xs">
          Select a chat to start messaging or create a new conversation to connect with friends.
        </p>
      </motion.div>
    </div>
  );
}
