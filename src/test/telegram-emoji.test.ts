import { describe, expect, it, vi } from "vitest";
import { runTelegramAction } from "../../server/telegram-actions";

describe("Telegram emoji categories", () => {
  it("normalizes emoji groups and keeps the server-provided hash", async () => {
    const client = {
      invoke: vi.fn().mockResolvedValue({
        className: "messages.EmojiGroups",
        hash: 418,
        groups: [{ title: "Smileys", iconEmojiId: "77", emoticons: ["😀", "😄", null] }],
      }),
    };

    await expect(runTelegramAction(client, "getEmojiGroups", { scope: "emoji", hash: 12 })).resolves.toEqual({
      hash: 418,
      groups: [{ title: "Smileys", iconEmojiId: "77", emoticons: ["😀", "😄"] }],
    });
    expect(client.invoke.mock.calls[0][0]).toMatchObject({ className: "messages.GetEmojiGroups", hash: 12 });
  });

  it("preserves the cached category hash when Telegram returns not-modified", async () => {
    const client = { invoke: vi.fn().mockResolvedValue({ className: "messages.EmojiGroupsNotModified" }) };

    await expect(runTelegramAction(client, "getEmojiGroups", { scope: "status", hash: 91 })).resolves.toEqual({
      notModified: true,
      hash: 91,
      groups: [],
    });
    expect(client.invoke.mock.calls[0][0]).toMatchObject({ className: "messages.GetEmojiStatusGroups", hash: 91 });
  });

  it("loads custom emoji documents for a selected category emoticon", async () => {
    const document = {
      id: "123",
      accessHash: "456",
      fileReference: Buffer.from("reference"),
      dcId: 2,
      mimeType: "application/x-tgsticker",
      size: 20,
      attributes: [{ className: "DocumentAttributeCustomEmoji", alt: "😀", stickerset: { shortName: "custom" } }],
    };
    const client = {
      invoke: vi.fn()
        .mockResolvedValueOnce({ className: "EmojiList", hash: "58", documentId: ["123"] })
        .mockResolvedValueOnce([document]),
    };

    const result = await runTelegramAction(client, "getCustomEmoji", { emoticon: "😀", hash: "4" });

    expect(client.invoke).toHaveBeenCalledTimes(2);
    expect(client.invoke.mock.calls[0][0]).toMatchObject({ className: "messages.SearchCustomEmoji", emoticon: "😀" });
    expect(client.invoke.mock.calls[1][0]).toMatchObject({ className: "messages.GetCustomEmojiDocuments" });
    expect(result).toMatchObject({
      hash: "58",
      stickers: [{ id: "123", emoji: "😀", isCustomEmoji: true, setName: "custom" }],
    });
  });

  it("rejects invalid category hashes before calling Telegram", async () => {
    const client = { invoke: vi.fn() };

    await expect(runTelegramAction(client, "getEmojiGroups", { scope: "emoji", hash: -1 })).rejects.toThrow("category hash is invalid");
    expect(client.invoke).not.toHaveBeenCalled();
  });

  it("updates and clears emoji status with Telegram status constructors", async () => {
    const client = { invoke: vi.fn().mockResolvedValue(true) };

    await runTelegramAction(client, "setEmojiStatus", { documentId: "123" });
    expect(client.invoke.mock.calls[0][0]).toMatchObject({
      className: "account.UpdateEmojiStatus",
      emojiStatus: { className: "EmojiStatus", documentId: expect.anything() },
    });

    await runTelegramAction(client, "setEmojiStatus", { documentId: null });
    expect(client.invoke.mock.calls[1][0]).toMatchObject({
      className: "account.UpdateEmojiStatus",
      emojiStatus: { className: "EmojiStatusEmpty" },
    });
  });

  it("uses Telegram emoji markup when setting an emoji profile photo", async () => {
    const client = { invoke: vi.fn().mockResolvedValue({}) };

    await runTelegramAction(client, "setProfileEmoji", { documentId: "123" });

    expect(client.invoke.mock.calls[0][0]).toMatchObject({
      className: "photos.UploadProfilePhoto",
      videoEmojiMarkup: { className: "VideoSizeEmojiMarkup", emojiId: expect.anything(), backgroundColors: [0x3390ec, 0x2d9efd] },
    });
  });

  it("returns GIF results and sends the selected inline result", async () => {
    const peer = { type: "user", id: "7", accessHash: "8" };
    const client = {
      getInputEntity: vi.fn().mockResolvedValue({ className: "InputUser", userId: "3" }),
      invoke: vi.fn()
        .mockResolvedValueOnce({ queryId: "55", nextOffset: "next", results: [{ id: "gif-1", title: "A GIF", type: "gif" }] })
        .mockResolvedValueOnce({}),
    };

    const results = await runTelegramAction(client, "getGifResults", { peer, query: "cats" });
    expect(results).toMatchObject({ queryId: "55", nextOffset: "next", results: [{ id: "gif-1", title: "A GIF" }] });
    await runTelegramAction(client, "sendGif", { peer, queryId: results.queryId, resultId: results.results[0].id });
    expect(client.invoke.mock.calls[1][0]).toMatchObject({ className: "messages.SendInlineBotResult", id: "gif-1" });
  });

  it("accepts signed cache hashes for Telegram sticker categories", async () => {
    const client = { invoke: vi.fn().mockResolvedValue({ className: "messages.StickersNotModified" }) };

    await expect(runTelegramAction(client, "getStickerCategory", { emoticon: "🐱", hash: "-42" })).resolves.toEqual({
      notModified: true,
      hash: "-42",
      stickers: [],
    });
    expect(String(client.invoke.mock.calls[0][0].hash)).toBe("-42");
  });
});
