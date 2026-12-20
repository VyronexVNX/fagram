import { useEffect, useState } from "react";
import { Camera, CameraOff, Mic, MicOff, PhoneOff, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { DialogItem } from "@/lib/telegram/dialogs";
import type { CallMode } from "./CallsPage";

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

export function CallOverlay({
  contact,
  mode,
  onEnd,
}: {
  contact: DialogItem;
  mode: CallMode;
  onEnd: () => void;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(mode === "video");

  useEffect(() => {
    const timer = window.setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const initials = contact.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onEnd(); }}>
      <DialogContent className="flex h-[100dvh] w-full max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-background p-0 text-foreground [&>button]:hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>{mode === "video" ? "Video call" : "Voice call"} preview with {contact.name}</DialogTitle>
          <DialogDescription>Call controls preview. No live audio or video is connected.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              {mode === "video" ? <Video aria-hidden="true" /> : <Mic aria-hidden="true" />}
            </span>
            <div>
              <p className="text-sm font-semibold">{mode === "video" ? "Video call" : "Voice call"}</p>
              <p className="text-xs text-muted-foreground">UI preview · {formatDuration(elapsed)}</p>
            </div>
          </div>
          <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">Preview only</span>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-6 py-8">
          <div className="relative flex flex-col items-center text-center">
            <div className="flex size-36 items-center justify-center rounded-full bg-primary text-4xl font-semibold text-primary-foreground ring-8 ring-border/60 sm:size-44">
              {initials || contact.name.charAt(0).toUpperCase()}
            </div>
            <h2 className="mt-7 font-display text-2xl font-semibold sm:text-3xl">{contact.name}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{mode === "video" && cameraEnabled ? "Camera preview is not connected" : "Call preview is active"}</p>
            <p className="mt-6 max-w-sm text-xs leading-relaxed text-muted-foreground">
              These controls demonstrate the call experience only. No call is placed and no device media is accessed.
            </p>
          </div>
        </div>

        <footer className="flex flex-col items-center gap-5 border-t border-border px-5 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="size-12 rounded-full border border-border bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground"
              aria-label={muted ? "Unmute microphone preview" : "Mute microphone preview"}
              aria-pressed={muted}
              onClick={() => setMuted((value) => !value)}
            >
              {muted ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
            </Button>
            {mode === "video" && (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="size-12 rounded-full border border-border bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground"
                aria-label={cameraEnabled ? "Turn camera preview off" : "Turn camera preview on"}
                aria-pressed={cameraEnabled}
                onClick={() => setCameraEnabled((value) => !value)}
              >
                {cameraEnabled ? <Camera aria-hidden="true" /> : <CameraOff aria-hidden="true" />}
              </Button>
            )}
            <Button
              type="button"
              variant="destructive"
              size="icon"
              className="size-12 rounded-full"
              aria-label="End call preview"
              onClick={onEnd}
            >
              <PhoneOff aria-hidden="true" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Call preview controls</p>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
