import bigInt from "big-integer";
import { randomBytes } from "node:crypto";
import { Api, TelegramClient } from "telegram";
import { CustomFile } from "telegram/client/uploads.js";
import { serializeDialog, serializeMessage, toInputPeer } from "./telegram.js";
import { getTelegramConfig } from "./telegram-config.js";

const MAX_TRANSFER_BYTES = 3 * 1024 * 1024;

function requirePeer(value: unknown) {
  return toInputPeer(value);
}

function safeLimit(value: unknown, fallback: number, maximum: number) {
  const limit = Number(value);
  return Number.isInteger(limit) && limit > 0 ? Math.min(limit, maximum) : fallback;
}

function safeMessageId(value: unknown) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("A valid Telegram message is required.");
  return id;
}

function safeMessageIds(value: unknown) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) {
    throw new Error("Select between 1 and 100 Telegram messages.");
  }
  return value.map(safeMessageId);
}

type TelegramRecord = Record<string, unknown>;

type StoryPeerDetails = {
  peer: {
    type: "user" | "group" | "channel";
    id: string;
    accessHash?: string;
    self?: boolean;
  };
  name: string;
  username?: string;
};

function asRecord(value: unknown): TelegramRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? value as TelegramRecord : {};
}

function asRecordArray(value: unknown): TelegramRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is TelegramRecord => Boolean(entry) && typeof entry === "object" && !Array.isArray(entry));
}

function mediaBytes(base64Value: unknown) {
  if (typeof base64Value !== "string" || base64Value.length > Math.ceil(MAX_TRANSFER_BYTES * 4 / 3) + 8) {
    throw new Error("Attachments must be 3 MB or smaller.");
  }
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64Value)) {
    throw new Error("The attachment could not be read.");
  }
  const buffer = Buffer.from(base64Value, "base64");
  if (buffer.length === 0 || buffer.length > MAX_TRANSFER_BYTES) {
    throw new Error("Attachments must be between 1 byte and 3 MB.");
  }
  return buffer;
}

function safeFilename(value: unknown) {
  const name = String(value || "attachment").replace(/[\\/\0]/g, "_").slice(0, 180);
  return name || "attachment";
}

type SerializedTelegramSticker = {
  id: string;
  emoji: string;
  setName?: string;
  isCustomEmoji: boolean;
  isAnimated: boolean;
  isVideo: boolean;
  w?: number;
  h?: number;
  sourceEmoji?: string;
  doc: {
    id: string;
    accessHash: string;
    fileReference: string;
    dcId: number;
    mimeType: string;
    size: number;
    attributes: Array<Record<string, unknown>>;
  };
};

function documentAttributes(attributes: unknown) {
  return asRecordArray(attributes).map((attribute) => {
    const result: Record<string, unknown> = { className: attribute.className };
    for (const key of ["alt", "fileName", "duration", "voice", "title", "w", "h"]) {
      if (attribute[key] !== undefined) result[key] = attribute[key];
    }
    const stickerSet = asRecord(attribute.stickerset);
    if (typeof stickerSet.shortName === "string") result.stickerset = { shortName: stickerSet.shortName };
    return result;
  });
}

function serializeSticker(value: unknown): SerializedTelegramSticker | null {
  const document = asRecord(value);
  const attributes = asRecordArray(document.attributes);
  const stickerAttribute = attributes.find((attribute) => attribute.className === "DocumentAttributeSticker");
  const customEmojiAttribute = attributes.find((attribute) => attribute.className === "DocumentAttributeCustomEmoji");
  if (!stickerAttribute && !customEmojiAttribute) return null;
  const sizeAttribute = attributes.find((attribute) => attribute.className === "DocumentAttributeImageSize");
  const stickerSet = asRecord(stickerAttribute?.stickerset);
  const customEmojiSet = asRecord(customEmojiAttribute?.stickerset);
  const fileReference = Buffer.isBuffer(document.fileReference)
    ? document.fileReference
    : Array.isArray(document.fileReference)
      ? Buffer.from(document.fileReference.filter((byte): byte is number => typeof byte === "number"))
      : Buffer.alloc(0);
  const setName = stickerSet.shortName || customEmojiSet.shortName;
  return {
    id: String(document.id ?? ""),
    emoji: String(stickerAttribute?.alt || customEmojiAttribute?.alt || "Sticker"),
    ...(typeof setName === "string" ? { setName } : {}),
    isCustomEmoji: !!customEmojiAttribute,
    isAnimated: attributes.some((attribute) => attribute.className === "DocumentAttributeAnimated"),
    isVideo: attributes.some((attribute) => attribute.className === "DocumentAttributeVideo"),
    ...(typeof sizeAttribute?.w === "number" ? { w: sizeAttribute.w } : {}),
    ...(typeof sizeAttribute?.h === "number" ? { h: sizeAttribute.h } : {}),
    doc: {
      id: String(document.id ?? ""),
      accessHash: String(document.accessHash ?? ""),
      fileReference: fileReference.toString("base64"),
      dcId: Number(document.dcId || 0),
      mimeType: String(document.mimeType || "application/octet-stream"),
      size: Number(document.size || 0),
      attributes: documentAttributes(attributes),
    },
  };
}

function safeEmoji(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.length > 32) {
    throw new Error("Choose a valid Telegram emoji.");
  }
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code < 32 || (code >= 127 && code <= 159)) throw new Error("Choose a valid Telegram emoji.");
  }
  return value;
}


function safeHash(value: unknown) {
  const hash = Number(value ?? 0);
  if (!Number.isInteger(hash) || hash < 0 || hash > 2_147_483_647) throw new Error("The Telegram category hash is invalid.");
  return hash;
}

function safeLong(value: unknown, label = "Telegram document", allowZero = false) {
  const text = String(value ?? (allowZero ? "0" : ""));
  const pattern = allowZero ? /^(?:0|[1-9]\d{0,18})$/ : /^[1-9]\d{0,18}$/;
  if (!pattern.test(text)) throw new Error(`The ${label} ID is invalid.`);
  const parsed = bigInt(text);
  if (parsed.greater(bigInt("9223372036854775807"))) throw new Error(`The ${label} ID is invalid.`);
  return parsed;
}

function safeSignedLong(value: unknown, label: string) {
  const text = String(value ?? "0");
  if (!/^-?(?:0|[1-9]\d{0,18})$/.test(text)) throw new Error(`The ${label} is invalid.`);
  const parsed = bigInt(text);
  if (parsed.greater(bigInt("9223372036854775807")) || parsed.lesser(bigInt("-9223372036854775808"))) {
    throw new Error(`The ${label} is invalid.`);
  }
  return parsed;
}

function serializeEmojiGroups(value: unknown, previousHash: number) {
  const result = asRecord(value);
  if (String(result.className || "").includes("NotModified")) return { notModified: true, hash: previousHash, groups: [] };
  return {
    hash: safeHash(result.hash ?? previousHash),
    groups: asRecordArray(result.groups).slice(0, 100).map((group) => ({
      title: String(group.title || "Emoji").slice(0, 80),
      iconEmojiId: String(group.iconEmojiId || ""),
      emoticons: Array.isArray(group.emoticons)
        ? group.emoticons.filter((emoji): emoji is string => typeof emoji === "string" && emoji.length > 0 && emoji.length <= 32).slice(0, 200)
        : [],
    })),
  };
}

function serializeDocumentList(documents: unknown): SerializedTelegramSticker[] {
  return asRecordArray(documents).slice(0, 100).map(serializeSticker)
    .filter((sticker): sticker is SerializedTelegramSticker => sticker !== null);
}

export async function runTelegramAction(client: TelegramClient, action: string, payload: TelegramRecord = {}): Promise<unknown> {
  switch (action) {
    case "getClientConfig":
      return getTelegramConfig(client);

    case "getMe":
      return client.getMe().then((user) => ({
        id: String(user.id),
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        username: user.username || "",
      }));

    case "getPeerProfile": {
      const isSelf = payload.self === true;
      const ref = isSelf ? { type: "user", id: "0", self: true } : payload.peer;
      const inputPeer = requirePeer(ref);
      const entity = await client.getEntity(inputPeer);
      const peerType = isSelf ? "user" : ref?.type;
      let full: { about?: unknown; participantsCount?: unknown; participants?: { participants?: unknown[] }; commonChatsCount?: unknown; birthday?: { day?: unknown; month?: unknown; year?: unknown } } | null = null;
      try {
        if (peerType === "user") {
          const user = isSelf
            ? new Api.InputUserSelf()
            : new Api.InputUser({ userId: bigInt(ref.id), accessHash: bigInt(ref.accessHash) });
          full = (await client.invoke(new Api.users.GetFullUser({ id: user })))?.fullUser;
        } else if (peerType === "channel") {
          const channel = new Api.InputChannel({ channelId: bigInt(ref.id), accessHash: bigInt(ref.accessHash) });
          full = (await client.invoke(new Api.channels.GetFullChannel({ channel })))?.fullChat;
        } else if (peerType === "group") {
          full = (await client.invoke(new Api.messages.GetFullChat({ chatId: bigInt(ref.id) })))?.fullChat;
        }
      } catch {
        // Some profiles do not expose full details to the signed-in account.
      }
      let photoUrl: string | undefined;
      try {
        const photo = await client.downloadProfilePhoto(entity, { isBig: false });
        if (photo) {
          const bytes = Buffer.isBuffer(photo) ? photo : Buffer.from(photo);
          if (bytes.length > 0 && bytes.length <= 512 * 1024) photoUrl = `data:image/jpeg;base64,${bytes.toString("base64")}`;
        }
      } catch {
        // A missing or inaccessible profile photo should not hide the profile.
      }
      const participantsCount = Number(full?.participantsCount ?? full?.participants?.participants?.length);
      const commonChatsCount = Number(full?.commonChatsCount);
      const day = Number(full?.birthday?.day);
      const month = Number(full?.birthday?.month);
      const year = Number(full?.birthday?.year);
      const birthdayDate = new Date(Date.UTC(Number.isInteger(year) && year >= 1 && year <= 9999 ? year : 2000, month - 1, day));
      const birthday = Number.isInteger(day) && Number.isInteger(month) && month >= 1 && month <= 12 && day >= 1 && birthdayDate.getUTCMonth() === month - 1 && birthdayDate.getUTCDate() === day
        ? { day, month, ...(Number.isInteger(year) && year >= 1 && year <= 9999 ? { year } : {}) }
        : undefined;
      const statusKinds: Record<string, "online" | "offline" | "recently" | "lastWeek" | "lastMonth"> = {
        UserStatusOnline: "online", UserStatusOffline: "offline", UserStatusRecently: "recently", UserStatusLastWeek: "lastWeek", UserStatusLastMonth: "lastMonth",
      };
      const statusKind = statusKinds[entity.status?.className];
      const wasOnline = Number(entity.status?.wasOnline);
      const status = statusKind ? { kind: statusKind, ...(statusKind === "offline" && Number.isSafeInteger(wasOnline) && wasOnline > 0 ? { wasOnline } : {}) } : undefined;
      const usernames = Array.isArray(entity.usernames)
        ? entity.usernames.filter((item) => item?.active && typeof item.username === "string").map((item) => item.username).slice(0, 20)
        : [];
      return {
        id: String(entity.id ?? ""),
        firstName: String(entity.firstName || ""),
        lastName: String(entity.lastName || ""),
        name: String(entity.title || [entity.firstName, entity.lastName].filter(Boolean).join(" ") || entity.username || "Telegram profile"),
        username: typeof entity.username === "string" ? entity.username : undefined,
        usernames,
        phone: peerType === "user" && typeof entity.phone === "string" ? entity.phone : undefined,
        about: typeof full?.about === "string" ? full.about.slice(0, 4096) : undefined,
        birthday: peerType === "user" ? birthday : undefined,
        status: peerType === "user" ? status : undefined,
        commonChatsCount: peerType === "user" && Number.isSafeInteger(commonChatsCount) && commonChatsCount >= 0 ? commonChatsCount : undefined,
        membersCount: Number.isSafeInteger(participantsCount) && participantsCount >= 0 ? participantsCount : undefined,
        photoUrl,
        kind: peerType === "user" ? "user" : entity.broadcast ? "channel" : "group",
        verified: !!entity.verified,
        premium: peerType === "user" && !!entity.premium,
        bot: peerType === "user" && !!entity.bot,
      };
    }

    case "listDialogs": {
      const dialogs = await client.getDialogs({ limit: 80 });
      return dialogs.map(serializeDialog).filter(Boolean);
    }

    case "getPeerPhotos": {
      if (!Array.isArray(payload.peers) || payload.peers.length === 0 || payload.peers.length > 8) {
        throw new Error("Select between 1 and 8 Telegram profiles.");
      }
      const peers = payload.peers.map(requirePeer);
      return Promise.all(peers.map(async (peer: unknown) => {
        try {
          const photo = await client.downloadProfilePhoto(peer, { isBig: false });
          if (!photo) return null;
          const bytes = Buffer.isBuffer(photo) ? photo : Buffer.from(photo);
          return bytes.length > 0 && bytes.length <= 512 * 1024
            ? `data:image/jpeg;base64,${bytes.toString("base64")}`
            : null;
        } catch {
          return null;
        }
      }));
    }

    case "getHistory": {
      const peer = requirePeer(payload.peer);
      const messages = await client.getMessages(peer, {
        limit: safeLimit(payload.limit, 30, 100),
        offsetId: Math.max(0, Number(payload.offsetId) || 0),
      });
      return messages
        .filter((message) => message && (message.message || message.media || message.action))
        .map(serializeMessage)
        .reverse();
    }

    case "searchMessages": {
      const query = String(payload.query || "").trim().slice(0, 128);
      if (!query) return [];
      const messages = await client.getMessages(requirePeer(payload.peer), {
        search: query,
        limit: safeLimit(payload.limit, 30, 50),
      });
      return messages
        .filter((message) => message && (message.message || message.media))
        .map(serializeMessage);
    }

    case "searchGlobal": {
      const query = String(payload.query || "").trim().slice(0, 64);
      if (query.length < 2) return [];
      const result = await client.invoke(new Api.contacts.Search({ q: query, limit: safeLimit(payload.limit, 20, 50) }));
      const hits = [];
      for (const user of result?.users || []) {
        if (!user) continue;
        hits.push({
          id: String(user.id),
          name: `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.username || "Unknown",
          username: user.username,
          peer: {
            type: "user",
            id: String(user.id),
            accessHash: user.accessHash == null ? undefined : String(user.accessHash),
            self: !!user.self,
          },
          isUser: true,
          isGroup: false,
          isChannel: false,
        });
      }
      for (const chat of result?.chats || []) {
        if (!chat) continue;
        const channel = chat.className === "Channel";
        hits.push({
          id: String(chat.id),
          name: chat.title || chat.username || "Unknown",
          username: chat.username,
          peer: channel
            ? { type: "channel", id: String(chat.id), accessHash: String(chat.accessHash) }
            : { type: "group", id: String(chat.id) },
          isUser: false,
          isGroup: !channel || !chat.broadcast,
          isChannel: channel && !!chat.broadcast,
        });
      }
      return hits.slice(0, safeLimit(payload.limit, 20, 50));
    }

    case "resolveReplySnippets": {
      const ids = Array.isArray(payload.ids)
        ? payload.ids.map(Number).filter((id: number) => Number.isSafeInteger(id) && id > 0).slice(0, 100)
        : [];
      if (!ids.length) return {};
      const messages = await client.getMessages(requirePeer(payload.peer), { ids });
      return Object.fromEntries(
        messages
          .filter(Boolean)
          .map((message) => {
            const sender = asRecord(message.sender);
            return [
              String(message.id),
              {
                name: sender.firstName || sender.title || sender.username,
                text: message.message || (message.media ? "Attachment" : ""),
              },
            ];
          })
      );
    }

    case "downloadMessageMedia": {
      const peer = requirePeer(payload.peer);
      const [message] = await client.getMessages(peer, { ids: safeMessageId(payload.messageId) });
      if (!message?.media) return null;
      const result = await client.downloadMedia(message, {});
      if (!result) return null;
      const buffer = Buffer.isBuffer(result)
        ? result
        : typeof result === "string"
          ? Buffer.from(result)
          : result instanceof Uint8Array
            ? Buffer.from(result)
            : null;
      if (!buffer) throw new Error("Telegram returned media in an unsupported format.");
      if (buffer.length > MAX_TRANSFER_BYTES) throw new Error("This file is too large to preview in the app.");
      return {
        base64: buffer.toString("base64"),
        mimeType: message.media.document?.mimeType || (message.media.photo ? "image/jpeg" : "application/octet-stream"),
      };
    }

    case "sendText": {
      const text = String(payload.text || "");
      const { messageLengthMax } = await getTelegramConfig(client);
      if (!text.trim() || text.length > messageLengthMax || Buffer.byteLength(text, "utf8") > 4 * messageLengthMax) {
        throw new Error(`Messages must contain text and be no longer than ${messageLengthMax} characters.`);
      }
      const result = await client.sendMessage(requirePeer(payload.peer), {
        message: text,
        ...(payload.replyToId ? { replyTo: safeMessageId(payload.replyToId) } : {}),
      });
      return serializeMessage(result);
    }

    case "sendCustomEmoji": {
      const emoji = safeEmoji(payload.emoji);
      const documentId = safeLong(payload.documentId);
      const result = await client.sendMessage(requirePeer(payload.peer), {
        message: emoji,
        formattingEntities: [new Api.MessageEntityCustomEmoji({ offset: 0, length: emoji.length, documentId })],
        ...(payload.replyToId ? { replyTo: safeMessageId(payload.replyToId) } : {}),
      });
      return serializeMessage(result);
    }

    case "editMessageText": {
      const text = String(payload.text || "");
      const { messageLengthMax } = await getTelegramConfig(client);
      if (text.length > messageLengthMax || Buffer.byteLength(text, "utf8") > 4 * messageLengthMax) throw new Error(`Messages must be no longer than ${messageLengthMax} characters.`);
      const result = await client.editMessage(requirePeer(payload.peer), {
        message: safeMessageId(payload.messageId),
        text,
      });
      return serializeMessage(result);
    }

    case "deleteMessages": {
      const ids = safeMessageIds(payload.ids);
      await client.deleteMessages(requirePeer(payload.peer), ids, { revoke: true });
      return { success: true };
    }

    case "forwardMessages": {
      const ids = safeMessageIds(payload.messageIds);
      const result = await client.forwardMessages(requirePeer(payload.toPeer), {
        fromPeer: requirePeer(payload.fromPeer),
        messages: ids,
      });
      return result.map(serializeMessage);
    }

    case "sendReaction": {
      const emoji = typeof payload.emoji === "string" ? payload.emoji.slice(0, 32) : "";
      await client.invoke(new Api.messages.SendReaction({
        peer: requirePeer(payload.peer),
        msgId: safeMessageId(payload.messageId),
        reaction: emoji ? [new Api.ReactionEmoji({ emoticon: emoji })] : [],
        addToRecent: true,
      }));
      return { success: true };
    }

    case "sendMedia": {
      const buffer = mediaBytes(payload.base64);
      const file = new CustomFile(safeFilename(payload.fileName), buffer.length, "", buffer);
      const mimeType = String(payload.mimeType || "").slice(0, 128);
      const forceDocument = !mimeType.startsWith("image/") && !mimeType.startsWith("video/");
      const result = await client.sendFile(requirePeer(payload.peer), {
        file,
        caption: String(payload.caption || "").slice(0, 1024),
        forceDocument,
        ...(payload.replyToId ? { replyTo: safeMessageId(payload.replyToId) } : {}),
      });
      return serializeMessage(result);
    }

    case "sendVoiceNote": {
      const buffer = mediaBytes(payload.base64);
      const file = new CustomFile(safeFilename(payload.fileName || "voice-note.ogg"), buffer.length, "", buffer);
      const duration = Math.max(1, Math.min(3600, Math.round(Number(payload.duration) || 1)));
      const result = await client.sendFile(requirePeer(payload.peer), {
        file,
        voiceNote: true,
        attributes: [new Api.DocumentAttributeAudio({ voice: true, duration })],
        ...(payload.replyToId ? { replyTo: safeMessageId(payload.replyToId) } : {}),
      });
      return serializeMessage(result);
    }

    case "getEmojiGroups": {
      const scope = payload.scope === "status" ? "status" : payload.scope === "profile" ? "profile" : "emoji";
      const hash = safeHash(payload.hash);
      const request = scope === "status"
        ? new Api.messages.GetEmojiStatusGroups({ hash })
        : scope === "profile"
          ? new Api.messages.GetEmojiProfilePhotoGroups({ hash })
          : new Api.messages.GetEmojiGroups({ hash });
      return serializeEmojiGroups(await client.invoke(request), hash);
    }

    case "getEmojiStickers": {
      const hash = safeSignedLong(payload.hash, "emoji sticker hash");
      const result = await client.invoke(new Api.messages.GetEmojiStickers({ hash }));
      if (String(result?.className || "").includes("NotModified")) {
        return { notModified: true, hash: String(hash), stickers: [] };
      }
      return {
        hash: String(result?.hash ?? hash),
        stickers: serializeDocumentList(result?.documents),
      };
    }

    case "getStickerCategory": {
      const emoticon = safeEmoji(payload.emoticon);
      const hash = safeSignedLong(payload.hash, "sticker category hash");
      const result = await client.invoke(new Api.messages.GetStickers({ emoticon, hash }));
      if (String(result?.className || "").includes("NotModified")) {
        return { notModified: true, hash: String(hash), stickers: [] };
      }
      return {
        hash: String(result?.hash ?? hash),
        stickers: serializeDocumentList(result?.stickers).map((sticker) => ({ ...sticker, sourceEmoji: emoticon })),
      };
    }

    case "getCustomEmoji": {
      const emoticon = safeEmoji(payload.emoticon);
      const hash = safeSignedLong(payload.hash, "custom emoji hash");
      const search = await client.invoke(new Api.messages.SearchCustomEmoji({ emoticon, hash }));
      if (String(search?.className || "").includes("NotModified")) {
        return { notModified: true, hash: String(hash), stickers: [] };
      }
      const documentIds = Array.isArray(search?.documentId) ? search.documentId.slice(0, 100) : [];
      if (documentIds.length === 0) return { hash: String(search?.hash ?? hash), stickers: [] };
      const documents = await client.invoke(new Api.messages.GetCustomEmojiDocuments({
        documentId: documentIds.map((id: unknown) => bigInt(String(id))),
      }));
      return {
        hash: String(search?.hash ?? hash),
        stickers: serializeDocumentList(documents).map((sticker) => ({ ...sticker, sourceEmoji: emoticon })),
      };
    }

    case "getGifResults": {
      const query = typeof payload.query === "string" ? payload.query.trim().slice(0, 64) : "";
      const offset = typeof payload.offset === "string" ? payload.offset.slice(0, 128) : "";
      const result = await client.invoke(new Api.messages.GetInlineBotResults({
        bot: await client.getInputEntity("@gif"),
        peer: requirePeer(payload.peer),
        query,
        offset,
      }));
      let previewBytes = 0;
      const results = await Promise.all(asRecordArray(result?.results).slice(0, 12).map(async (item) => {
        let thumbnail: string | undefined;
        if (item.document) {
          const document = asRecord(item.document);
          const downloaded = await client.downloadMedia(item.document, { thumb: -1 }).catch(() => null);
          if (downloaded) {
            const buffer = Buffer.isBuffer(downloaded) ? downloaded : Buffer.from(downloaded);
            if (buffer.length > 0 && buffer.length <= 256 * 1024 && previewBytes + buffer.length <= 2 * 1024 * 1024) {
              previewBytes += buffer.length;
              thumbnail = `data:${String(document.mimeType || "image/webp")};base64,${buffer.toString("base64")}`;
            }
          }
        }
        return {
          id: String(item.id || "").slice(0, 128),
          title: String(item.title || item.description || "GIF").slice(0, 100),
          description: String(item.description || "").slice(0, 160),
          type: String(item.type || "gif").slice(0, 32),
          thumbnail,
        };
      }));
      return {
        queryId: String(result?.queryId ?? ""),
        nextOffset: String(result?.nextOffset || "").slice(0, 128),
        results: results.filter((item) => item.id),
      };
    }

    case "sendGif": {
      const queryId = safeLong(payload.queryId, "GIF query");
      const resultId = typeof payload.resultId === "string" ? payload.resultId.slice(0, 128) : "";
      if (!resultId) throw new Error("Choose a GIF before sending.");
      await client.invoke(new Api.messages.SendInlineBotResult({
        peer: requirePeer(payload.peer),
        queryId,
        id: resultId,
        randomId: bigInt(randomBytes(8).readBigUInt64BE().toString()).mod(bigInt("9223372036854775807")).add(1),
        clearDraft: true,
      }));
      return { success: true };
    }

    case "setEmojiStatus": {
      const documentId = payload.documentId === null || payload.documentId === "" || payload.documentId === "0"
        ? null
        : safeLong(payload.documentId, "emoji status");
      await client.invoke(new Api.account.UpdateEmojiStatus({
        emojiStatus: documentId ? new Api.EmojiStatus({ documentId }) : new Api.EmojiStatusEmpty(),
      }));
      return { success: true };
    }

    case "setProfileEmoji": {
      const emojiId = safeLong(payload.documentId, "profile emoji");
      await client.invoke(new Api.photos.UploadProfilePhoto({
        videoEmojiMarkup: new Api.VideoSizeEmojiMarkup({
          emojiId,
          backgroundColors: [0x3390ec, 0x2d9efd],
        }),
      }));
      return { success: true };
    }

    case "getStickers": {
      const result = await client.invoke(new Api.messages.GetRecentStickers({ hash: bigInt(0) }));
      return (result?.stickers || [])
        .map(serializeSticker)
        .filter(Boolean)
        .slice(0, safeLimit(payload.limit, 100, 300));
    }

    case "downloadStickerThumb": {
      const stickerId = safeLong(payload.stickerId, "sticker");
      const sourceEmoji = typeof payload.sourceEmoji === "string" ? safeEmoji(payload.sourceEmoji) : "";
      let document: TelegramRecord | undefined;
      if (payload.isCustomEmoji === true) {
        const documents = await client.invoke(new Api.messages.GetCustomEmojiDocuments({ documentId: [stickerId] }));
        document = asRecordArray(documents)[0];
      } else if (sourceEmoji) {
        const category = await client.invoke(new Api.messages.GetStickers({ emoticon: sourceEmoji, hash: bigInt(0) }));
        document = asRecordArray(category?.stickers).find((item) => String(item.id) === String(stickerId));
      } else {
        const recent = await client.invoke(new Api.messages.GetRecentStickers({ hash: bigInt(0) }));
        document = asRecordArray(recent?.stickers).find((item) => String(item.id) === String(stickerId));
      }
      if (!document) return null;
      const downloaded = await client.downloadMedia(document, { thumb: -1 });
      if (!downloaded) return null;
      const buffer = Buffer.isBuffer(downloaded) ? downloaded : Buffer.from(downloaded);
      if (buffer.length > MAX_TRANSFER_BYTES) return null;
      return {
        base64: buffer.toString("base64"),
        mimeType: String(document.mimeType || "image/webp"),
      };
    }

    case "downloadStickerThumbnails": {
      if (!Array.isArray(payload.ids) || payload.ids.length === 0 || payload.ids.length > 20) {
        throw new Error("Choose up to 20 sticker previews at a time.");
      }
      const ids = payload.ids.map((id: unknown) => String(safeLong(id, "sticker")));
      const sourceEmoji = typeof payload.sourceEmoji === "string" ? safeEmoji(payload.sourceEmoji) : "";
      let documents: TelegramRecord[] = [];
      if (payload.isCustomEmoji === true) {
        documents = asRecordArray(await client.invoke(new Api.messages.GetCustomEmojiDocuments({
          documentId: ids.map((id: string) => bigInt(id)),
        })));
      } else if (sourceEmoji) {
        const category = await client.invoke(new Api.messages.GetStickers({ emoticon: sourceEmoji, hash: bigInt(0) }));
        documents = asRecordArray(category?.stickers);
      } else {
        const recent = await client.invoke(new Api.messages.GetRecentStickers({ hash: bigInt(0) }));
        documents = asRecordArray(recent?.stickers);
      }
      const requested = new Set(ids);
      let totalBytes = 0;
      const thumbnails = await Promise.all(documents
        .filter((document) => requested.has(String(document.id)))
        .slice(0, 20)
        .map(async (document) => {
          const downloaded = await client.downloadMedia(document, { thumb: -1 }).catch(() => null);
          if (!downloaded) return null;
          const buffer = Buffer.isBuffer(downloaded) ? downloaded : Buffer.from(downloaded);
          if (buffer.length === 0 || buffer.length > 256 * 1024 || totalBytes + buffer.length > 2 * 1024 * 1024) return null;
          totalBytes += buffer.length;
          return { id: String(document.id), base64: buffer.toString("base64"), mimeType: String(document.mimeType || "image/webp") };
        }));
      return { thumbnails: thumbnails.filter(Boolean) };
    }

    case "sendSticker": {
      const document = asRecord(asRecord(payload.sticker).doc);
      if (!document.id || !document.accessHash || typeof document.fileReference !== "string") {
        throw new Error("That sticker is no longer available. Refresh the sticker list and try again.");
      }
      const inputDocument = new Api.InputDocument({
        id: bigInt(String(document.id)),
        accessHash: bigInt(String(document.accessHash)),
        fileReference: Buffer.from(document.fileReference, "base64"),
      });
      const result = await client.sendFile(requirePeer(payload.peer), { file: inputDocument });
      return serializeMessage(result);
    }

    case "pinDialog":
      await client.pinDialogs([requirePeer(payload.peer)], !!payload.pinned);
      return { success: true };

    case "muteDialog":
      await client.muteDialogs([requirePeer(payload.peer)], !!payload.muted);
      return { success: true };

    case "sendTypingAction":
      await client.invoke(new Api.messages.SetTyping({
        peer: requirePeer(payload.peer),
        action: payload.typing
          ? new Api.SendMessageTypingAction()
          : new Api.SendMessageCancelAction(),
      }));
      return { success: true };

    case "markRead":
      await client.markAsRead(requirePeer(payload.peer), Number(payload.maxId) > 0 ? safeMessageId(payload.maxId) : undefined);
      return { success: true };

    case "listStories": {
      const result = asRecord(await client.invoke(new Api.stories.GetAllStories({})));
      const users = asRecordArray(result.users);
      const chats = asRecordArray(result.chats);
      const groups = asRecordArray(result.peerStories).flatMap((peerStories) => {
        const peer = asRecord(peerStories.peer);
        const peerClass = String(peer.className || "");
        let details: StoryPeerDetails | null = null;

        if (peerClass === "PeerUser" || peer.userId != null) {
          const user = users.find((candidate) => String(candidate.id) === String(peer.userId));
          if (user) {
            const username = typeof user.username === "string" ? user.username : undefined;
            const name = `${String(user.firstName || "")} ${String(user.lastName || "")}`.trim() || username || "Telegram user";
            details = {
              peer: { type: "user", id: String(user.id), accessHash: String(user.accessHash || ""), self: Boolean(user.self) },
              name,
              username,
            };
          }
        } else if (peerClass === "PeerChannel" || peer.channelId != null) {
          const chat = chats.find((candidate) => String(candidate.id) === String(peer.channelId));
          if (chat) {
            const username = typeof chat.username === "string" ? chat.username : undefined;
            details = {
              peer: { type: "channel", id: String(chat.id), accessHash: String(chat.accessHash || "") },
              name: String(chat.title || username || "Telegram channel"),
              username,
            };
          }
        } else if (peerClass === "PeerChat" || peer.chatId != null) {
          const chat = chats.find((candidate) => String(candidate.id) === String(peer.chatId));
          if (chat) {
            details = { peer: { type: "group", id: String(chat.id) }, name: String(chat.title || "Telegram group") };
          }
        }

        if (!details) return [];
        const maxReadId = Number(peerStories.maxReadId || 0);
        const stories = asRecordArray(peerStories.stories)
          .filter((story) => Number.isSafeInteger(Number(story.id)) && Number(story.id) > 0)
          .map((story) => {
            const media = asRecord(story.media);
            const document = asRecord(media.document);
            const attributes = asRecordArray(document.attributes);
            const mimeType = typeof document.mimeType === "string" ? document.mimeType : "";
            const isVideo = attributes.some((attribute) => attribute.className === "DocumentAttributeVideo") || mimeType.startsWith("video/");
            const isPhoto = Boolean(media.photo) || mimeType.startsWith("image/");
            return {
              id: Number(story.id),
              caption: String(story.caption || ""),
              date: Number(story.date || 0) * 1000,
              expiresAt: Number(story.expireDate || 0) * 1000,
              isRead: Number(story.id) <= maxReadId,
              mediaKind: isVideo ? "video" : isPhoto ? "photo" : "other",
              mediaMime: mimeType || (media.photo ? "image/jpeg" : "application/octet-stream"),
            };
          });
        return [{
          peer: details.peer,
          name: details.name,
          username: details.username,
          isOwn: Boolean(details.peer.self),
          hasUnread: stories.some((story) => !story.isRead),
          stories,
        }];
      });
      return {
        count: Number(result.count || 0),
        state: String(result.state || ""),
        hasMore: Boolean(result.hasMore),
        groups,
      };
    }

    case "downloadStoryMedia": {
      const peer = requirePeer(payload.peer);
      const storyId = safeMessageId(payload.storyId);
      const result = asRecord(await client.invoke(new Api.stories.GetStoriesByID({ peer, id: [storyId] })));
      const story = asRecordArray(result.stories).find((item) => Number(item.id) === storyId);
      if (!story || !story.media) return null;
      const media = asRecord(story.media);
      const downloaded = await client.downloadMedia(story.media, {});
      if (!downloaded) return null;
      const buffer = Buffer.isBuffer(downloaded)
        ? downloaded
        : typeof downloaded === "string"
          ? Buffer.from(downloaded)
          : downloaded instanceof Uint8Array
            ? Buffer.from(downloaded)
            : null;
      if (!buffer) throw new Error("Telegram returned story media in an unsupported format.");
      if (buffer.length > MAX_TRANSFER_BYTES) throw new Error("Story media larger than 3 MB cannot be previewed here.");
      const document = asRecord(media.document);
      const mimeType = typeof document.mimeType === "string" ? document.mimeType : media.photo ? "image/jpeg" : "application/octet-stream";
      return { base64: buffer.toString("base64"), mimeType };
    }

    case "markStoriesRead": {
      await client.invoke(new Api.stories.ReadStories({
        peer: requirePeer(payload.peer),
        maxId: safeMessageId(payload.maxId),
      }));
      return { success: true };
    }

    case "sendStory": {
      const buffer = mediaBytes(payload.base64);
      const mimeType = String(payload.mimeType || "").slice(0, 128).toLowerCase();
      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        throw new Error("Choose a JPEG, PNG, or WebP photo for your Telegram story.");
      }
      const caption = String(payload.caption || "").trim();
      if (caption.length > 1024) throw new Error("Story captions must be 1,024 characters or shorter.");
      const file = new CustomFile(safeFilename(payload.fileName || "story-photo"), buffer.length, "", buffer);
      const uploaded = await client.uploadFile({ file });
      const privacy = payload.privacy === "everyone"
        ? [new Api.InputPrivacyValueAllowAll()]
        : [new Api.InputPrivacyValueAllowContacts()];
      await client.invoke(new Api.stories.SendStory({
        peer: new Api.InputPeerSelf(),
        media: new Api.InputMediaUploadedPhoto({ file: uploaded }),
        caption: caption || undefined,
        privacyRules: privacy,
        randomId: bigInt(randomBytes(8).readBigUInt64LE().toString()),
        period: 86400,
      }));
      return { success: true };
    }

    default:
      throw new Error("That Telegram action is not supported.");
  }
}
