import { Api, type TelegramClient } from "telegram";

type ConfigClient = Pick<TelegramClient, "invoke">;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

export type TelegramClientConfig = {
  messageLengthMax: number;
  chatSizeMax: number | null;
  megagroupSizeMax: number | null;
  aboutLengthDefault: number;
  aboutLengthPremium: number;
  captionLengthDefault: number;
  captionLengthPremium: number;
  mtprotoSource: "live" | "cached" | "default";
  appSource: "live" | "cached" | "default";
};

type ConfigState = {
  value: TelegramClientConfig;
  appHash: number;
  hasAppConfig: boolean;
  hasMtprotoConfig: boolean;
  lastAttempt: number;
  pending: Promise<TelegramClientConfig> | null;
  refreshAgain: boolean;
};

const states = new WeakMap<object, ConfigState>();
const REFRESH_INTERVAL = 60 * 60 * 1000;

function stateFor(client: object): ConfigState {
  let state = states.get(client);
  if (!state) {
    state = {
      value: {
        messageLengthMax: 4096,
        chatSizeMax: null,
        megagroupSizeMax: null,
        aboutLengthDefault: 70,
        aboutLengthPremium: 140,
        captionLengthDefault: 1024,
        captionLengthPremium: 4096,
        mtprotoSource: "default",
        appSource: "default",
      },
      appHash: 0,
      hasAppConfig: false,
      hasMtprotoConfig: false,
      lastAttempt: 0,
      pending: null,
      refreshAgain: false,
    };
    states.set(client, state);
  }
  return state;
}

function positiveInteger(value: unknown, fallback: number | null): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 1_000_000
    ? value
    : fallback;
}

function appNumbers(config: unknown): Record<string, number> {
  const root = record(config);
  if (root.className !== "JsonObject" || !Array.isArray(root.value)) return {};
  const values: Record<string, number> = {};
  const allowed = new Set(["about_length_limit_default", "about_length_limit_premium", "caption_length_limit_default", "caption_length_limit_premium"]);
  for (const item of root.value) {
    const entry = record(item);
    const inner = record(entry.value);
    if (typeof entry.key === "string" && allowed.has(entry.key) && inner.className === "JsonNumber") {
      const value = positiveInteger(inner.value, null);
      if (value !== null) values[entry.key] = value;
    }
  }
  return values;
}

async function refreshOnce(client: ConfigClient, state: ConfigState) {
  const [mtproto, app] = await Promise.allSettled([
    client.invoke(new Api.help.GetConfig()),
    client.invoke(new Api.help.GetAppConfig({ hash: state.hasAppConfig ? state.appHash : 0 })),
  ]);

  if (mtproto.status === "fulfilled" && mtproto.value?.className === "Config") {
    const config = mtproto.value;
    state.value.messageLengthMax = positiveInteger(config.messageLengthMax, 4096) as number;
    state.value.chatSizeMax = positiveInteger(config.chatSizeMax, null);
    state.value.megagroupSizeMax = positiveInteger(config.megagroupSizeMax, null);
    state.hasMtprotoConfig = true;
    state.value.mtprotoSource = "live";
  } else {
    state.value.mtprotoSource = state.hasMtprotoConfig ? "cached" : "default";
  }

  if (app.status === "fulfilled" && app.value?.className === "help.AppConfig") {
    const values = appNumbers(app.value.config);
    state.value.aboutLengthDefault = values.about_length_limit_default ?? 70;
    state.value.aboutLengthPremium = values.about_length_limit_premium ?? 140;
    state.value.captionLengthDefault = values.caption_length_limit_default ?? 1024;
    state.value.captionLengthPremium = values.caption_length_limit_premium ?? 4096;
    state.appHash = Number.isSafeInteger(app.value.hash) ? app.value.hash : 0;
    state.hasAppConfig = true;
    state.value.appSource = "live";
  } else if (app.status === "fulfilled" && app.value?.className === "help.AppConfigNotModified" && state.hasAppConfig) {
    state.value.appSource = "live";
  } else {
    state.value.appSource = state.hasAppConfig ? "cached" : "default";
  }
  state.lastAttempt = Date.now();
}

export function refreshTelegramConfig(client: ConfigClient): Promise<TelegramClientConfig> {
  const state = stateFor(client);
  if (state.pending) {
    state.refreshAgain = true;
    return state.pending;
  }
  state.pending = (async () => {
    do {
      state.refreshAgain = false;
      await refreshOnce(client, state);
    } while (state.refreshAgain);
    return { ...state.value };
  })().finally(() => { state.pending = null; });
  return state.pending;
}

export function getTelegramConfig(client: ConfigClient): Promise<TelegramClientConfig> {
  const state = stateFor(client);
  if (state.pending) return state.pending;
  if (!state.lastAttempt || Date.now() - state.lastAttempt >= REFRESH_INTERVAL) return refreshTelegramConfig(client);
  return Promise.resolve({ ...state.value });
}
