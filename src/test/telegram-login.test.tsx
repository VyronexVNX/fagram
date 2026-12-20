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

    const submitForm = (input: HTMLElement) => {
      const form = input.closest("form");
      if (!form) throw new Error("Input is not inside a form");
      fireEvent.submit(form);
    };

    fireEvent.change(screen.getByLabelText("Phone number"), {
      target: { value: "(415) 555-0123" },
    });
    submitForm(screen.getByLabelText("Phone number"));

    await waitFor(() => expect(sendCode).toHaveBeenCalledWith("+14155550123"));
    const codeInput = await screen.findByLabelText("Telegram login code");
    fireEvent.change(codeInput, { target: { value: "12345" } });
    submitForm(codeInput);

    const passwordInput = await screen.findByLabelText("Telegram two-step verification password");
    expect(await screen.findByText(/Use your saved phrase/)).toBeInTheDocument();
    fireEvent.change(passwordInput, {
      target: { value: "telegram-cloud-password" },
    });
    submitForm(passwordInput);

    await waitFor(() => {
      expect(signInWithCode).toHaveBeenCalledWith("12345");
      expect(checkPassword).toHaveBeenCalledWith("telegram-cloud-password");
      expect(onSignedIn).toHaveBeenCalledTimes(1);
    });
  });
});
