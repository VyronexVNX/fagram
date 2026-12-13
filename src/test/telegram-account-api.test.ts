import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  readAccounts: vi.fn(),
  updateAccounts: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("../../server/telegram-accounts", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../server/telegram-accounts")>();
  return { ...original, readAccounts: mocks.readAccounts, updateAccounts: mocks.updateAccounts };
});
vi.mock("../../server/telegram", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../server/telegram")>();
  return { ...original, getTelegramCredentials: () => ({ apiId: 1, apiHash: "test" }), createTelegramClient: mocks.createClient };
});

import handler from "../../api/telegram-auth";

const secret = "a".repeat(43);
const user = { id: "123", firstName: "Alex", lastName: "", username: "alex" };

async function request(accountId: string, withSecret = true, body: Record<string, string> = { action: "switchAccount", accountId }) {
  const headers: Record<string, string> = {};
  const req: any = { method: "POST", headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", ...(withSecret ? { cookie: `fagram_tg_accounts=${Buffer.from(secret).toString("base64url")}` } : {}) }, body };
  let response = "";
  const res: any = { statusCode: 0, setHeader: (name: string, value: unknown) => { headers[name] = value as string; }, getHeader: (name: string) => headers[name], end: (value: string) => { response = value; } };
  await handler(req, res);
  return { status: res.statusCode, body: JSON.parse(response), headers };
}

describe("Telegram account switching", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readAccounts.mockResolvedValue([{ user, session: "saved-session" }]);
    mocks.updateAccounts.mockImplementation(async (_secret, update) => update([{ user, session: "saved-session" }]));
    mocks.createClient.mockResolvedValue({ checkAuthorization: async () => true, getMe: async () => user, session: { save: () => "verified-session" }, disconnect: async () => {} });
  });

  it("rejects switching without the browser vault capability", async () => {
    expect((await request("123", false)).status).toBe(401);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("rejects adding an account once the vault is full", async () => {
    mocks.readAccounts.mockResolvedValue(Array.from({ length: 20 }, (_, i) => ({ user: { ...user, id: String(i + 1) }, session: `session-${i}` })));
    const result = await request("", true, { action: "sendCode", phone: "+12025550123" });
    expect(result.status).toBe(409);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("rejects accounts not owned by the vault", async () => {
    expect((await request("999")).status).toBe(404);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("verifies the selected account before issuing its session cookie", async () => {
    const result = await request("123");
    expect(result.status).toBe(200);
    expect(mocks.createClient).toHaveBeenCalledWith("saved-session");
    expect(result.headers["Set-Cookie"].toString()).toContain("fagram_tg_session=");
    expect(result.body.user.id).toBe("123");
  });

  it("rejects a session whose Telegram identity does not match", async () => {
    mocks.createClient.mockResolvedValue({ checkAuthorization: async () => true, getMe: async () => ({ ...user, id: "999" }), session: { save: () => "wrong-session" }, disconnect: async () => {} });
    const result = await request("123");
    expect(result.status).toBe(401);
    expect(result.headers["Set-Cookie"]).toBeUndefined();
  });
});
