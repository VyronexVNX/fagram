import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { TelegramConfigSettings } from "@/components/app/TelegramConfigSettings";
import { requestTelegram, subscribeNewMessages, subscribeRawUpdates } from "@/lib/telegram/client";

vi.mock("@/lib/telegram/client", () => ({
  requestTelegram: vi.fn(),
  subscribeNewMessages: vi.fn(),
  subscribeRawUpdates: vi.fn(),
}));

describe("Telegram configuration settings", () => {
  it("displays limits and reloads them when Telegram sends an update", async () => {
    let onUpdate: (update: { className: string }) => void = () => {};
    vi.mocked(subscribeRawUpdates).mockImplementation(async (listener) => {
      onUpdate = listener;
      return () => {};
    });
    vi.mocked(subscribeNewMessages).mockResolvedValue(() => {});
    vi.mocked(requestTelegram).mockResolvedValue({
      messageLengthMax: 4096, chatSizeMax: 200, megagroupSizeMax: 200000,
      aboutLengthDefault: 70, aboutLengthPremium: 140, captionLengthDefault: 1024,
      captionLengthPremium: 4096, mtprotoSource: "live", appSource: "default",
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><TelegramConfigSettings accountId="1" /></QueryClientProvider>);
    expect(await screen.findByText("1,024 standard / 4,096 Premium")).toBeInTheDocument();
    expect(screen.getByText(/cached data or defaults/)).toBeInTheDocument();
    act(() => onUpdate({ className: "UpdateConfig" }));
    await waitFor(() => expect(requestTelegram).toHaveBeenCalledTimes(2));
  });
});
