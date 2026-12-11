import { useQuery } from "@tanstack/react-query";
import { AtSign, ExternalLink, Info, UsersRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getPeerProfile, type DialogItem } from "@/lib/telegram/dialogs";

type Props = { dialog: DialogItem; accountId: string; open: boolean; onOpenChange: (open: boolean) => void };

export function PeerProfileDialog({ dialog, accountId, open, onOpenChange }: Props) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["telegram-profile", accountId, dialog.id],
    queryFn: () => getPeerProfile(dialog.peer),
    enabled: open && !!accountId,
    staleTime: 60_000,
    retry: false,
  });
  const name = data?.name || dialog.name;
  const kind = data?.kind || (dialog.isChannel ? "channel" : dialog.isGroup ? "group" : "user");
  const label = kind === "channel" ? "Channel" : kind === "group" ? "Group" : "Telegram profile";
  const username = data?.username?.replace(/^@/, "");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto rounded-3xl sm:max-w-md">
        <DialogHeader className="items-center pt-3 text-center">
          <Avatar className="size-20"><AvatarImage src={data?.photoUrl || dialog.avatarUrl} alt={`${name} profile photo`} /><AvatarFallback className="bg-primary text-2xl font-semibold text-primary-foreground">{name.charAt(0).toUpperCase()}</AvatarFallback></Avatar>
          <DialogTitle className="pt-2 font-display text-xl">{name}</DialogTitle>
          <DialogDescription>{label}{data?.membersCount !== undefined ? ` · ${data.membersCount.toLocaleString()} ${kind === "channel" ? "subscribers" : "members"}` : ""}</DialogDescription>
          {data?.verified && <Badge variant="secondary">Verified by Telegram</Badge>}
        </DialogHeader>
        {isLoading ? <p role="status" className="py-4 text-center text-sm text-muted-foreground">Loading profile details…</p> : isError ? <p role="status" className="py-4 text-center text-sm text-muted-foreground">Some profile details could not be loaded. Try again later.</p> : (
          <div className="flex flex-col gap-4 pt-2">
            {data?.about && <div className="flex gap-3 rounded-2xl border border-border p-4"><Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><div><p className="text-xs text-muted-foreground">About</p><p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{data.about}</p></div></div>}
            {username && <div className="flex items-center gap-3 rounded-2xl border border-border p-4"><AtSign className="size-4 shrink-0 text-primary" aria-hidden="true" /><div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">Username</p><p className="mt-1 truncate text-sm">@{username}</p></div><Button asChild variant="ghost" size="icon"><a href={`https://t.me/${encodeURIComponent(username)}`} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name} on Telegram`}><ExternalLink aria-hidden="true" /></a></Button></div>}
            {!data?.about && !username && <p className="flex items-center justify-center gap-2 py-3 text-sm text-muted-foreground"><UsersRound className="size-4" aria-hidden="true" />No additional public details available.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
