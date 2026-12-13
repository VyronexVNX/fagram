import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { Redis } from "@upstash/redis";

export const MAX_TELEGRAM_ACCOUNTS = 20;
const VAULT_TTL = 60 * 60 * 24 * 30;

export class AccountVaultExpiredError extends Error {
  constructor() {
    super("Account storage has expired.");
    this.name = "AccountVaultExpiredError";
  }
}

type AccountUser = { id: string; firstName: string; lastName: string; username: string };
export type StoredAccount = { user: AccountUser; session: string };

function redisClient() {
  const url = process.env.KV_REST_API_URL?.trim();
  const token = process.env.KV_REST_API_TOKEN?.trim();
  if (!url || !token) throw new Error("Account storage is temporarily unavailable.");
  return new Redis({ url, token, automaticDeserialization: false });
}

function vaultKey(secret: string) {
  return `fagram:telegram:account-vault:${createHash("sha256").update(secret).digest("hex")}`;
}

function encryptionKey(secret: string) {
  return createHash("sha256").update("fagram:account-vault:encryption:").update(secret).digest();
}

export function newVaultSecret() {
  return randomBytes(32).toString("base64url");
}

export function isVaultSecret(value: string | null): value is string {
  return !!value && /^[A-Za-z0-9_-]{43}$/.test(value);
}

function encrypt(secret: string, accounts: StoredAccount[]) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(accounts), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

function decrypt(secret: string, value: string): StoredAccount[] {
  const parts = value.split(".");
  if (parts.length !== 3) throw new Error("Account storage could not be read.");
  const [iv, tag, encrypted] = parts.map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), iv);
  decipher.setAuthTag(tag);
  const result: unknown = JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8"));
  if (!Array.isArray(result) || result.length > MAX_TELEGRAM_ACCOUNTS || !result.every((account) =>
    account && typeof account === "object" && typeof account.session === "string" &&
    account.session.length > 0 && account.session.length <= 2048 &&
    account.user && typeof account.user.id === "string" && /^\d{1,32}$/.test(account.user.id) &&
    [account.user.firstName, account.user.lastName, account.user.username].every((part) => typeof part === "string" && part.length <= 256)
  )) throw new Error("Account storage could not be read.");
  return result as StoredAccount[];
}

export async function readAccounts(secret: string): Promise<StoredAccount[]> {
  const value = await redisClient().get<string>(vaultKey(secret));
  if (!value) throw new AccountVaultExpiredError();
  return decrypt(secret, value);
}

export async function updateAccounts(secret: string, update: (accounts: StoredAccount[]) => StoredAccount[], create = false) {
  const redis = redisClient();
  const key = vaultKey(secret);
  for (let attempt = 0; attempt < 5; attempt++) {
    const previous = await redis.get<string>(key);
    if (!previous && !create) throw new Error("Account storage has expired.");
    const accounts = previous ? decrypt(secret, previous) : [];
    const next = update(accounts);
    if (next.length > MAX_TELEGRAM_ACCOUNTS) throw new Error("You can add up to 20 accounts.");
    const value = encrypt(secret, next);
    const updated = await redis.eval<[string, string, number], number>(
      "local current = redis.call('GET', KEYS[1]); if (current or '') ~= ARGV[1] then return 0 end; redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3]); return 1",
      [key], [previous || "", value, VAULT_TTL]
    );
    if (updated === 1) return next;
  }
  throw new Error("Accounts changed in another tab. Please try again.");
}

export function saveAccount(accounts: StoredAccount[], account: StoredAccount) {
  const withoutExisting = accounts.filter((item) => item.user.id !== account.user.id);
  return [...withoutExisting, account];
}
