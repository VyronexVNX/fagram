import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatList } from "@/components/app/ChatList";

const mocks = vi.hoisted(() => ({
  listDialogs: vi.fn(),
  subscribeNewMessages: vi.fn(),
}));

vi.mock("@/lib/telegram/dialogs", () => ({
  listDialogs: mocks.listDialogs,
  subscribeNewMessages: mocks.subscribeNewMessages,
}));

import { useDialogs } from "@/hooks/useDialogs";

function DialogsHarness() {
  const { error, refresh } = useDialogs(true);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={() => void refresh()}>Retry</button>
    </>
  );
}

describe("useDialogs", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.subscribeNewMessages.mockResolvedValue(() => {});
  });

  it("surfaces dialog loading errors and retries on request", async () => {
    mocks.listDialogs
      .mockRejectedValueOnce(new Error("Telegram sign-in is not configured."))
      .mockResolvedValueOnce([]);
    render(<DialogsHarness />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Telegram sign-in is not configured.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(mocks.listDialogs).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});

describe("ChatList loading errors", () => {
  it("shows a retry action instead of an empty-chat message", () => {
    const onRetry = vi.fn();
    render(
      <ChatList
        dialogs={[]}
        loading={false}
        selectedId={null}
        onSelect={vi.fn()}
        error="Telegram sign-in is not configured."
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Telegram sign-in is not configured.");
    fireEvent.click(screen.getByRole("button", { name: "Retry loading chats" }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.queryByText("No conversations yet")).not.toBeInTheDocument();
  });
});
