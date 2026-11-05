import { Phone, Video } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DialogItem } from "@/lib/telegram/dialogs";

export type CallMode = "voice" | "video";

export function CallsPage({
  dialogs,
  onStartCall,
}: {
  dialogs: DialogItem[];
  onStartCall: (contact: DialogItem, mode: CallMode) => void;
}) {
  const contacts = dialogs.filter((dialog) => dialog.isUser);

  return (
    <div className="scrollbar-hide h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 pb-8 sm:p-8">
        <header>
          <p className="text-sm font-medium text-primary">Connect</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Calls</h1>
          <p className="mt-2 text-sm text-muted-foreground">Choose a Telegram contact to preview the voice or video call controls.</p>
        </header>

        <Alert className="border-primary/20 bg-primary/5">
          <Phone aria-hidden="true" />
          <AlertTitle>Call interface preview</AlertTitle>
          <AlertDescription>Live call signaling and audio/video capture are not connected in this release. No microphone or camera access is requested.</AlertDescription>
        </Alert>

        <Card className="rounded-3xl border-border/70 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">Telegram contacts</CardTitle>
            <CardDescription>Start a local preview to explore the call screen and its controls.</CardDescription>
          </CardHeader>
          <CardContent>
            {contacts.length === 0 ? (
              <div className="rounded-2xl bg-muted/50 px-4 py-8 text-center">
                <p className="text-sm font-medium">No direct contacts to show</p>
                <p className="mt-1 text-xs text-muted-foreground">Your Telegram user conversations will appear here.</p>
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {contacts.map((contact) => (
                  <li key={contact.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-11">
                        <AvatarImage src={contact.avatarUrl} alt="" />
                        <AvatarFallback className="bg-gradient-to-br from-fagram-primary to-fagram-secondary font-semibold text-primary-foreground">
                          {contact.name.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{contact.name}</p>
                        <p className="text-xs text-muted-foreground">{contact.isOnline ? "Online" : "Telegram contact"}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => onStartCall(contact, "voice")} aria-label={`Preview voice call with ${contact.name}`}>
                        <Phone aria-hidden="true" />
                        Voice
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => onStartCall(contact, "video")} aria-label={`Preview video call with ${contact.name}`}>
                        <Video aria-hidden="true" />
                        Video
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
