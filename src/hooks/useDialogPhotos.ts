import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { getPeerPhotos, type DialogItem } from "@/lib/telegram/dialogs";

const MAX_BATCH_REQUESTS = 2;
let activeRequests = 0;
const waitingRequests: Array<() => void> = [];

async function loadPhotos(dialogs: DialogItem[], signal: AbortSignal) {
  if (activeRequests < MAX_BATCH_REQUESTS) {
    activeRequests += 1;
  } else {
    await new Promise<void>((resolve) => waitingRequests.push(resolve));
  }

  try {
    if (signal.aborted) throw new DOMException("Request cancelled", "AbortError");
    return await getPeerPhotos(dialogs.map((dialog) => dialog.peer));
  } finally {
    const next = waitingRequests.shift();
    if (next) next();
    else activeRequests -= 1;
  }
}

export function useDialogPhotos(dialogs: DialogItem[], accountId: string) {
  const batches = useMemo(() => {
    const withPhotos = dialogs.filter((dialog) => dialog.photoId).sort((a, b) => a.id.localeCompare(b.id));
    const result: DialogItem[][] = [];
    for (let index = 0; index < withPhotos.length; index += 8) {
      result.push(withPhotos.slice(index, index + 8));
    }
    return result;
  }, [dialogs]);

  const results = useQueries({
    queries: batches.map((batch) => ({
      queryKey: ["telegram-dialog-photos", accountId, batch.map(({ id, photoId }) => [id, photoId])],
      queryFn: ({ signal }: { signal: AbortSignal }) => loadPhotos(batch, signal),
      enabled: !!accountId,
      staleTime: 30 * 60 * 1000,
      retry: false,
    })),
  });

  const photos = new Map<string, string>();
  batches.forEach((batch, batchIndex) => {
    batch.forEach((dialog, index) => {
      const url = results[batchIndex]?.data?.[index];
      if (url) photos.set(dialog.id, url);
    });
  });
  return dialogs.map((dialog) => ({ ...dialog, avatarUrl: photos.get(dialog.id) || dialog.avatarUrl }));
}
