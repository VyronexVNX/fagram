import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generateText: vi.fn(),
  gateway: vi.fn((model: string) => model),
  createTelegramClient: vi.fn(),
  readTelegramSession: vi.fn(),
  checkAiAssistantRateLimit: vi.fn(),
}));

vi.mock("ai", () => ({ generateText: mocks.generateText, gateway: mocks.gateway }));
vi.mock("../../server/telegram", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../server/telegram")>();
  return {
    ...original,
    createTelegramClient: mocks.createTelegramClient,
    readTelegramSession: mocks.readTelegramSession,
  };
});
vi.mock("../../server/telegram-rate-limit", () => ({ checkAiAssistantRateLimit: mocks.checkAiAssistantRateLimit }));

import handler from "../../api/ai-assistant";

async function request(body: Record<string, string>, session: string | null = "valid-session") {
  const headers: Record<string, string> = {};
  const req = {
    method: "POST",
    headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json" },
    body,
  } as unknown as Parameters<typeof handler>[0];
  let response = "";
  const res = {
    statusCode: 0,
    setHeader: (name: string, value: unknown) => { headers[name] = value as string; },
    end: (value: string) => { response = value; },
  } as unknown as Parameters<typeof handler>[1];
  mocks.readTelegramSession.mockReturnValue(session);
  await handler(req, res);
  return { status: res.statusCode, body: response ? JSON.parse(response) : {}, headers };
}

describe("AI assistant API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readTelegramSession.mockReturnValue("valid-session");
    mocks.checkAiAssistantRateLimit.mockResolvedValue(null);
    mocks.generateText.mockResolvedValue({ text: "Hello, hope your day is going well." });
    mocks.createTelegramClient.mockResolvedValue({ getMe: async () => ({ id: 123 }), disconnect: async () => {} });
  });

  it("requires a Telegram session before generating content", async () => {
    const response = await request({ mode: "draft", prompt: "Write a check-in" }, null);
    expect(response.status).toBe(401);
    expect(mocks.createTelegramClient).not.toHaveBeenCalled();
    expect(mocks.generateText).not.toHaveBeenCalled();
  });

  it("verifies the Telegram session and returns generated text", async () => {
    const response = await request({ mode: "draft", prompt: "Write a friendly check-in" });
    expect(response.status).toBe(200);
    expect(response.body.text).toBe("Hello, hope your day is going well.");
    expect(mocks.createTelegramClient).toHaveBeenCalledWith("valid-session");
    expect(mocks.generateText).toHaveBeenCalledOnce();
    expect(response.headers["Cache-Control"]).toContain("no-store");
  });

  it("does not generate content when the Telegram session is invalid", async () => {
    mocks.createTelegramClient.mockRejectedValue(new Error("invalid session"));
    const response = await request({ mode: "draft", prompt: "Write a friendly check-in" });
    expect(response.status).toBe(401);
    expect(mocks.generateText).not.toHaveBeenCalled();
  });

  it("requires a target language for translations", async () => {
    const response = await request({ mode: "translate", prompt: "Good morning" });
    expect(response.status).toBe(400);
    expect(mocks.generateText).not.toHaveBeenCalled();
  });

  it("rejects prompts over the supported limit", async () => {
    const response = await request({ mode: "ask", prompt: "x".repeat(2501) });
    expect(response.status).toBe(400);
    expect(mocks.generateText).not.toHaveBeenCalled();
  });
});
