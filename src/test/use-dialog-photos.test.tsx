import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useDialogPhotos } from "@/hooks/useDialogPhotos";
import { getPeerPhotos, type DialogItem } from "@/lib/telegram/dialogs";

vi.mock("@/lib/telegram/dialogs", () => ({ getPeerPhotos: vi.fn() }));

describe("useDialogPhotos", () => {
  it("adds Telegram photos to dialogs and leaves unavailable photos as fallbacks", async () => {
    vi.mocked(getPeerPhotos).mockResolvedValueOnce(["data:image/jpeg;base64,cGhvdG8=", null]);
    const dialogs = [
      { id: "user:1", photoId: "11", peer: { type: "user", id: "1" } },
      { id: "user:2", photoId: "22", peer: { type: "user", id: "2" } },
      { id: "user:3", peer: { type: "user", id: "3" } },
    ] as DialogItem[];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useDialogPhotos(dialogs, "account-1"), { wrapper });

    await waitFor(() => expect(result.current[0].avatarUrl).toBe("data:image/jpeg;base64,cGhvdG8="));
    expect(result.current[1].avatarUrl).toBeUndefined();
    expect(result.current[2].avatarUrl).toBeUndefined();
    expect(getPeerPhotos).toHaveBeenCalledWith([dialogs[0].peer, dialogs[1].peer]);
  });
});
