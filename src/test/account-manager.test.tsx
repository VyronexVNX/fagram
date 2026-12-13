import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ request: vi.fn(), reload: vi.fn() }));
vi.mock("@/lib/telegram/client", () => ({ requestTelegramAuth: mocks.request, reloadForAccountChange: mocks.reload }));
vi.mock("@/components/auth/PhoneLoginFlow", () => ({ PhoneLoginFlow: () => <div>Phone login</div> }));

import { AccountManager } from "@/components/app/AccountManager";

function renderManager() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><AccountManager signedIn currentId="1" /></QueryClientProvider>);
}

describe("Account manager", () => {
  beforeEach(() => vi.clearAllMocks());

  it("switches to the selected saved account", async () => {
    mocks.request.mockImplementation(async (action: string) => action === "accounts" ? { accounts: [{ id: "1", firstName: "Alex", lastName: "", username: "" }, { id: "2", firstName: "Sam", lastName: "", username: "sam" }] } : { success: true });
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: "Switch to Sam" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("switchAccount", { accountId: "2" }));
    expect(mocks.reload).toHaveBeenCalled();
  });

  it("disables adding another account at the limit", async () => {
    mocks.request.mockResolvedValue({ accounts: Array.from({ length: 20 }, (_, i) => ({ id: String(i + 1), firstName: `User ${i + 1}`, lastName: "", username: "" })) });
    renderManager();
    expect(await screen.findByRole("button", { name: "Add account" })).toBeDisabled();
    expect(screen.getByText("20 of 20 accounts")).toBeInTheDocument();
  });
});
