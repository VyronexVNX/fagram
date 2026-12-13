import type { IncomingMessage, ServerResponse } from "node:http";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createTelegramClient: vi.fn(),
  runTelegramAction: vi.fn(),
  checkTelegramRealtimeRateLimit: vi.fn(),
}));

vi.mock("../../server/telegram", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../server/telegram")>();
  return { ...original, createTelegramClient: mocks.createTelegramClient };
});
vi.mock("../../server/telegram-actions", () => ({ runTelegramAction: mocks.runTelegramAction }));
vi.mock("../../server/telegram-rate-limit", () => ({ checkTelegramRealtimeRateLimit: mocks.checkTelegramRealtimeRateLimit }));

import handler from "../../api/telegram-action";

function makeRequest(options: { body?: unknown; cookie?: string; origin?: string } = {}) {
  const headers: Record<string, string> = {
    host: "localhost",
    origin: options.origin ?? "http://localhost",
    "content-type": "application/json",
    ...(options.cookie ? { cookie: options.cookie } : {}),
  };
  const req = { method: "POST", headers, body: options.body ?? { action: "listDialogs", payload: {} } } as unknown as IncomingMessage & { method?: string; body?: unknown };
  const responseHeaders: Record<string, unknown> = {};
  let responseText = "";
  const res = {
    statusCode: 0,
    setHeader: (name: string, value: unknown) => { responseHeaders[name] = value; },
    getHeader: (name: string) => responseHeaders[name],
    end: (value?: string) => { responseText = value || ""; },
  } as unknown as ServerResponse;
  return handler(req, res).then(() => ({
    status: res.statusCode,
    body: JSON.parse(responseText),
    headers: responseHeaders,
  }));
}

const session = "telegram-session";
const sessionCookie = `fagram_tg_session=${Buffer.from(session).toString("base64url")}`;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.checkTelegramRealtimeRateLimit.mockResolvedValue(null);
  mocks.createTelegramClient.mockResolvedValue({ checkAuthorization: vi.fn().mockResolvedValue(true), disconnect: vi.fn() });
  mocks.runTelegramAction.mockResolvedValue([{ id: "chat:1" }]);
});

describe("Telegram action API", () => {
  it("rejects unauthenticated requests before connecting to Telegram", async () => {
    const result = await makeRequest();
    expect(result.status).toBe(401);
    expect(mocks.createTelegramClient).not.toHaveBeenCalled();
    expect(mocks.runTelegramAction).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests", async () => {
    const result = await makeRequest({ cookie: sessionCookie, origin: "https://attacker.example" });
    expect(result.status).toBe(403);
    expect(mocks.createTelegramClient).not.toHaveBeenCalled();
  });

  it("rejects actions outside the server allowlist", async () => {
    const result = await makeRequest({ cookie: sessionCookie, body: { action: "adminDeleteAll" } });
    expect(result.status).toBe(400);
    expect(mocks.createTelegramClient).not.toHaveBeenCalled();
  });

  it("runs an authorized action and returns its result", async () => {
    const result = await makeRequest({ cookie: sessionCookie });
    expect(result.status).toBe(200);
    expect(mocks.createTelegramClient).toHaveBeenCalledWith(session);
    expect(mocks.checkTelegramRealtimeRateLimit).toHaveBeenCalledOnce();
    expect(mocks.runTelegramAction).toHaveBeenCalledWith(expect.anything(), "listDialogs", {});
    expect(result.body.result).toEqual([{ id: "chat:1" }]);
  });

  it("fails closed when the Telegram session is no longer authorized", async () => {
    mocks.createTelegramClient.mockResolvedValue({ checkAuthorization: vi.fn().mockResolvedValue(false), disconnect: vi.fn() });
    const result = await makeRequest({ cookie: sessionCookie });
    expect(result.status).toBe(401);
    expect((result.headers["Set-Cookie"] as string[]).join(";")).toContain("fagram_tg_session=;");
    expect(mocks.runTelegramAction).not.toHaveBeenCalled();
  });
});
