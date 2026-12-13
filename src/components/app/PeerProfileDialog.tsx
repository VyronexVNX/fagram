import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getPeerProfile, type DialogItem } from "@/lib/telegram/dialogs";
import { ProfileDetails } from "@/components/app/ProfileDetails";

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
          <div className="flex flex-wrap justify-center gap-2">{data?.verified && <Badge variant="secondary">Verified by Telegram</Badge>}{data?.premium && <Badge variant="secondary">Telegram Premium</Badge>}{data?.bot && <Badge variant="secondary">Bot</Badge>}</div>
        </DialogHeader>
        {isLoading ? <p role="status" className="py-4 text-center text-sm text-muted-foreground">Loading profile details…</p> : isError ? <p role="status" className="py-4 text-center text-sm text-muted-foreground">Some profile details could not be loaded. Try again later.</p> : (
          <div className="flex flex-col gap-4 pt-2">
            {username && <Button asChild variant="outline"><a href={`https://t.me/${encodeURIComponent(username)}`} target="_blank" rel="noopener noreferrer">View on Telegram <ExternalLink aria-hidden="true" /></a></Button>}
            {data && <ProfileDetails profile={data} />}
            <p className="text-xs leading-relaxed text-muted-foreground">Details shown depend on this profile’s Telegram privacy settings.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
