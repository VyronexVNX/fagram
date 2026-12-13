import { describe, expect, it, vi } from "vitest";
import { getTelegramConfig, refreshTelegramConfig } from "../../server/telegram-config";
import { runTelegramAction } from "../../server/telegram-actions";

const numberEntry = (key: string, value: number) => ({ key, value: { className: "JsonNumber", value } });
const mtproto = { className: "Config", messageLengthMax: 8, chatSizeMax: 200, megagroupSizeMax: 1000, autologinToken: "secret" };
const appConfig = { className: "help.AppConfig", hash: 42, config: { className: "JsonObject", value: [numberEntry("caption_length_limit_default", 300), numberEntry("about_length_limit_default", 80), numberEntry("unrelated", 12)] } };

describe("Telegram configuration", () => {
  it("retrieves selected settings, uses documented app defaults, and caches results", async () => {
    const client = { invoke: vi.fn().mockResolvedValueOnce(mtproto).mockResolvedValueOnce(appConfig) };
    const config = await getTelegramConfig(client);
    expect(config).toMatchObject({ messageLengthMax: 8, chatSizeMax: 200, captionLengthDefault: 300, captionLengthPremium: 4096, aboutLengthDefault: 80, aboutLengthPremium: 140, mtprotoSource: "live", appSource: "live" });
    expect(config).not.toHaveProperty("autologinToken");
    expect(config).not.toHaveProperty("unrelated");
    await getTelegramConfig(client);
    expect(client.invoke).toHaveBeenCalledTimes(2);
  });

  it("refreshes with Telegram's hash and keeps cached values on errors", async () => {
    const client = { invoke: vi.fn().mockResolvedValueOnce(mtproto).mockResolvedValueOnce(appConfig)
      .mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ className: "help.AppConfigNotModified" }) };
    await getTelegramConfig(client);
    const config = await refreshTelegramConfig(client);
    expect(client.invoke.mock.calls[3][0].hash).toBe(42);
    expect(config).toMatchObject({ messageLengthMax: 8, captionLengthDefault: 300, mtprotoSource: "cached", appSource: "live" });
  });

  it("refreshes again if an update arrives during an in-flight refresh", async () => {
    let resolveConfig: (value: typeof mtproto) => void = () => {};
    const pendingConfig = new Promise<typeof mtproto>((resolve) => { resolveConfig = resolve; });
    const client = { invoke: vi.fn().mockReturnValueOnce(pendingConfig).mockResolvedValueOnce(appConfig)
      .mockResolvedValueOnce({ ...mtproto, messageLengthMax: 12 }).mockResolvedValueOnce({ className: "help.AppConfigNotModified" }) };
    const first = getTelegramConfig(client);
    const updated = refreshTelegramConfig(client);
    resolveConfig(mtproto);
    expect((await first).messageLengthMax).toBe(12);
    expect((await updated).messageLengthMax).toBe(12);
    expect(client.invoke).toHaveBeenCalledTimes(4);
  });

  it("uses safe defaults when Telegram is unavailable", async () => {
    const client = { invoke: vi.fn().mockRejectedValue(new Error("offline")) };
    const config = await getTelegramConfig(client);
    expect(config).toMatchObject({ messageLengthMax: 4096, chatSizeMax: null, captionLengthDefault: 1024, mtprotoSource: "default", appSource: "default" });
  });

  it("enforces the Telegram message limit on the server without rejecting multibyte text by bytes", async () => {
    const client = { invoke: vi.fn().mockResolvedValueOnce(mtproto).mockResolvedValueOnce(appConfig), sendMessage: vi.fn().mockResolvedValue({ id: 1 }) };
    const peer = { type: "group", id: "1" };
    await runTelegramAction(client, "sendText", { peer, text: "你好你好你好你好" });
    expect(client.sendMessage).toHaveBeenCalledTimes(1);
    await expect(runTelegramAction(client, "sendText", { peer, text: "123456789" })).rejects.toThrow("8 characters");
    expect(client.sendMessage).toHaveBeenCalledTimes(1);
  });
});
