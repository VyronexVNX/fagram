import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PhoneLoginFlow } from "@/components/auth/PhoneLoginFlow";
import { checkPassword, sendCode, signInWithCode } from "@/lib/telegram/auth";

vi.mock("@/lib/telegram/auth", () => ({
  checkPassword: vi.fn(),
  sendCode: vi.fn(),
  signInWithCode: vi.fn(),
}));

describe("Telegram phone login", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("completes phone, code, and two-step password screens", async () => {
    vi.mocked(sendCode).mockResolvedValue({ isCodeViaApp: true });
    vi.mocked(signInWithCode).mockResolvedValue({
      ok: false,
      needsPassword: true,
      passwordHint: "Use your saved phrase",
    });
    vi.mocked(checkPassword).mockResolvedValue({ ok: true });
    const onSignedIn = vi.fn();

    render(<PhoneLoginFlow onSignedIn={onSignedIn} />);

    fireEvent.change(screen.getByLabelText("Telegram phone number"), {
      target: { value: "+1 (415) 555-0123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send code/i }));

    await waitFor(() => expect(sendCode).toHaveBeenCalledWith("+14155550123"));
    fireEvent.change(await screen.findByLabelText("Telegram login code"), {
      target: { value: "12345" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify code/i }));

    expect(await screen.findByLabelText("Telegram two-step verification password")).toBeInTheDocument();
    expect(await screen.findByText(/Use your saved phrase/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Telegram two-step verification password"), {
      target: { value: "telegram-cloud-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => {
      expect(signInWithCode).toHaveBeenCalledWith("12345");
      expect(checkPassword).toHaveBeenCalledWith("telegram-cloud-password");
      expect(onSignedIn).toHaveBeenCalledTimes(1);
    });
  });
});
