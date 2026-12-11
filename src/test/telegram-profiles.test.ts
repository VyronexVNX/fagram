import { describe, expect, it, vi } from "vitest";
import { runTelegramAction } from "../../server/telegram-actions";

describe("Telegram profiles", () => {
  it("returns accessible channel details and photo from the signed-in client", async () => {
    const client = {
      getEntity: vi.fn().mockResolvedValue({ id: 42, title: "News", username: "news", broadcast: true, verified: true }),
      invoke: vi.fn().mockResolvedValue({ fullChat: { about: "Updates", participantsCount: 25 } }),
      downloadProfilePhoto: vi.fn().mockResolvedValue(Buffer.from("photo")),
    };
    const result = await runTelegramAction(client, "getPeerProfile", { peer: { type: "channel", id: "42", accessHash: "99" } });
    expect(result).toMatchObject({ name: "News", username: "news", about: "Updates", membersCount: 25, kind: "channel", verified: true, photoUrl: "data:image/jpeg;base64,cGhvdG8=" });
  });

  it("keeps basic profile visible when optional details are unavailable", async () => {
    const client = {
      getEntity: vi.fn().mockResolvedValue({ id: 12, firstName: "Alex" }),
      invoke: vi.fn().mockRejectedValue(new Error("Unavailable")),
      downloadProfilePhoto: vi.fn().mockRejectedValue(new Error("Unavailable")),
    };
    const result = await runTelegramAction(client, "getPeerProfile", { self: true });
    expect(result).toMatchObject({ id: "12", name: "Alex", kind: "user" });
    expect(result.photoUrl).toBeUndefined();
  });

  it("rejects invalid peer references before accessing Telegram", async () => {
    const client = { getEntity: vi.fn() };
    await expect(runTelegramAction(client, "getPeerProfile", { peer: null })).rejects.toThrow();
    expect(client.getEntity).not.toHaveBeenCalled();
  });
});
