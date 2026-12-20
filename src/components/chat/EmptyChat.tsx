import { motion } from "framer-motion";
import { Bell, Lock, MessageCircle, Radio, Search, ShieldCheck, Users } from "lucide-react";
import { FagramLogo } from "@/components/FagramLogo";

const highlights = [
  { icon: MessageCircle, title: "Real-time messages", description: "Messages arrive instantly across your Telegram chats." },
  { icon: Lock, title: "Private by design", description: "Your session stays in your browser and is never shared." },
  { icon: Users, title: "Every conversation", description: "Browse direct messages, groups, and channels in one place." },
];

const footerNotes = [
  { icon: Radio, label: "Live sync enabled" },
  { icon: ShieldCheck, label: "Secure session" },
  { icon: Search, label: "Search your chats" },
];

export function EmptyChat() {
  return (
    <main className="flex h-full flex-col items-center justify-center bg-background px-6 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex w-full max-w-2xl flex-col items-center text-center"
      >
        <FagramLogo size="md" className="mb-8" />
        <h2 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Your conversations, in real time.
        </h2>
        <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">
          Choose a chat from the list to start messaging. Your dialogs, unread counts, typing status, and new messages stay synchronized automatically.
        </p>

        <ul className="mt-10 grid w-full gap-px overflow-hidden rounded-2xl border border-border bg-border text-left sm:grid-cols-3">
          {highlights.map(({ icon: Icon, title, description }, index) => (
            <motion.li
              key={title}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + index * 0.07 }}
              className="bg-background p-5"
            >
              <Icon className="size-5 text-foreground" aria-hidden="true" />
              <p className="mt-4 text-sm font-semibold text-foreground">{title}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
            </motion.li>
          ))}
        </ul>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
          {footerNotes.map(({ icon: Icon, label }) => (
            <span key={label} className="flex items-center gap-1.5">
              <Icon className="size-3.5 text-foreground" aria-hidden="true" /> {label}
            </span>
          ))}
        </div>
      </motion.div>
    </main>
  );
}
