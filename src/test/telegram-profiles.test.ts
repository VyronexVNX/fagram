import { describe, expect, it, vi } from "vitest";
import { runTelegramAction } from "../../server/telegram-actions";
import { serializeDialog } from "../../server/telegram";

describe("Telegram profiles", () => {
  it("includes the profile photo identifier in dialog data", () => {
    const dialog = serializeDialog({
      entity: { className: "User", id: 12, accessHash: 34, firstName: "Alex", photo: { photoId: 56 } },
    });
    expect(dialog).toMatchObject({ id: "user:12", photoId: "56" });
  });

  it("returns accessible channel details and photo from the signed-in client", async () => {
    const client = {
      getEntity: vi.fn().mockResolvedValue({ id: 42, title: "News", username: "news", broadcast: true, verified: true }),
      invoke: vi.fn().mockResolvedValue({ fullChat: { about: "Updates", participantsCount: 25 } }),
      downloadProfilePhoto: vi.fn().mockResolvedValue(Buffer.from("photo")),
    };
    const result = await runTelegramAction(client, "getPeerProfile", { peer: { type: "channel", id: "42", accessHash: "99" } });
    expect(result).toMatchObject({ name: "News", username: "news", about: "Updates", membersCount: 25, kind: "channel", verified: true, photoUrl: "data:image/jpeg;base64,cGhvdG8=" });
  });

  it("returns profile details made available by Telegram", async () => {
    const client = {
      getEntity: vi.fn().mockResolvedValue({ id: 12, firstName: "Alex", lastName: "Lee", username: "alex", phone: "123456", premium: true, status: { className: "UserStatusOffline", wasOnline: 1700000000 }, usernames: [{ username: "alex", active: true }, { username: "alex2", active: true }, { username: "hidden", active: false }] }),
      invoke: vi.fn().mockResolvedValue({ fullUser: { about: "Hello", birthday: { day: 5, month: 4 }, commonChatsCount: 3 } }),
      downloadProfilePhoto: vi.fn().mockResolvedValue(null),
    };
    const result = await runTelegramAction(client, "getPeerProfile", { peer: { type: "user", id: "12", accessHash: "34" } });
    expect(result).toMatchObject({ firstName: "Alex", lastName: "Lee", username: "alex", usernames: ["alex", "alex2"], phone: "123456", premium: true, about: "Hello", birthday: { day: 5, month: 4 }, commonChatsCount: 3, status: { kind: "offline", wasOnline: 1700000000 } });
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

  it("loads available chat photos without failing the whole batch", async () => {
    const client = {
      downloadProfilePhoto: vi.fn()
        .mockResolvedValueOnce(Buffer.from("photo"))
        .mockRejectedValueOnce(new Error("Unavailable")),
    };
    const peers = [{ type: "user", id: "1", accessHash: "2" }, { type: "group", id: "3" }];
    await expect(runTelegramAction(client, "getPeerPhotos", { peers })).resolves.toEqual([
      "data:image/jpeg;base64,cGhvdG8=",
      null,
    ]);
  });

  it("validates every photo peer before accessing Telegram", async () => {
    const client = { downloadProfilePhoto: vi.fn() };
    await expect(runTelegramAction(client, "getPeerPhotos", { peers: [{ type: "group", id: "1" }, null] })).rejects.toThrow();
    expect(client.downloadProfilePhoto).not.toHaveBeenCalled();
  });

  it("rejects invalid peer references before accessing Telegram", async () => {
    const client = { getEntity: vi.fn() };
    await expect(runTelegramAction(client, "getPeerProfile", { peer: null })).rejects.toThrow();
    expect(client.getEntity).not.toHaveBeenCalled();
  });
});
