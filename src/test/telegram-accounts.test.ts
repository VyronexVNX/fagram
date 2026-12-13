import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => new Map<string, string>());
vi.mock("@upstash/redis", () => ({
  Redis: class {
    async get(key: string) { return storage.get(key) ?? null; }
    async eval(_script: string, keys: string[], args: [string, string, number]) {
      if ((storage.get(keys[0]) ?? "") !== args[0]) return 0;
      storage.set(keys[0], args[1]);
      return 1;
    }
  },
}));

import { newVaultSecret, readAccounts, saveAccount, updateAccounts } from "../../server/telegram-accounts";

const account = (id: string) => ({ user: { id, firstName: `User ${id}`, lastName: "", username: "" }, session: `private-session-${id}` });

describe("Telegram account vault", () => {
  beforeEach(() => {
    storage.clear();
    process.env.KV_REST_API_URL = "https://example.invalid";
    process.env.KV_REST_API_TOKEN = "test-token";
  });

  it("encrypts sessions and isolates vaults by browser secret", async () => {
    const secret = newVaultSecret();
    await updateAccounts(secret, () => [account("1")], true);
    expect([...storage.values()][0]).not.toContain("private-session-1");
    await expect(readAccounts(secret)).resolves.toEqual([account("1")]);
    await expect(readAccounts(newVaultSecret())).rejects.toThrow("expired");
  });

  it("rejects more than 20 accounts while permitting an existing account to be refreshed", async () => {
    const secret = newVaultSecret();
    const accounts = Array.from({ length: 20 }, (_, i) => account(String(i + 1)));
    await updateAccounts(secret, () => accounts, true);
    await expect(updateAccounts(secret, (items) => saveAccount(items, account("21")))).rejects.toThrow("20 accounts");
    const refreshed = { ...account("1"), session: "updated-session" };
    await updateAccounts(secret, (items) => saveAccount(items, refreshed));
    expect(await readAccounts(secret)).toHaveLength(20);
    expect((await readAccounts(secret)).find((item) => item.user.id === "1")).toEqual(refreshed);
  });

  it("fails closed rather than recreating an expired vault", async () => {
    const secret = newVaultSecret();
    await expect(updateAccounts(secret, () => [account("1")])).rejects.toThrow("expired");
    expect(storage.size).toBe(0);
  });
});
