import { motion } from "framer-motion";
import { Bell, Lock, MessageCircle, Radio, Search, ShieldCheck, Users } from "lucide-react";
import { FagramLogo } from "@/components/FagramLogo";

const highlights = [
  { icon: MessageCircle, title: "Real-time messages", description: "Messages arrive instantly across your Telegram chats." },
  { icon: Lock, title: "Private by design", description: "Your session stays in your browser and is never shared." },
  { icon: Users, title: "Every conversation", description: "Browse direct messages, groups, and channels in one place." },
];

export function EmptyChat() {
  return (
    <main className="relative flex h-full flex-col items-center justify-center overflow-hidden bg-background px-6 py-10">
      <div className="pointer-events-none absolute left-1/2 top-1/4 size-80 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative flex w-full max-w-2xl flex-col items-center text-center"
      >
        <div className="mb-6 rounded-[2rem] border border-primary/20 bg-card/70 p-5 shadow-2xl shadow-primary/10 backdrop-blur-xl">
          <FagramLogo size="lg" showGlow />
        </div>
        <div className="mb-8 flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary">
          <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-primary" /></span>
          Telegram connection is live
        </div>
        <h2 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Your conversations, <span className="gradient-text">in real time.</span>
        </h2>
        <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">
          Choose a chat from the left to start messaging. Your dialogs, unread counts, typing status, and new messages stay synchronized automatically.
        </p>

        <div className="mt-10 grid w-full gap-3 text-left sm:grid-cols-3">
          {highlights.map(({ icon: Icon, title, description }, index) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 + index * 0.08 }}
              className="rounded-2xl border border-border/70 bg-card/60 p-4 backdrop-blur-sm"
            >
              <div className="mb-3 flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-4" /></div>
              <p className="text-sm font-semibold text-foreground">{title}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
            </motion.div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><Radio className="size-3.5 text-primary" /> Live sync enabled</span>
          <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-primary" /> Secure session</span>
          <span className="flex items-center gap-1.5"><Search className="size-3.5 text-primary" /> Search your chats</span>
        </div>
      </motion.div>
    </main>
  );
}
