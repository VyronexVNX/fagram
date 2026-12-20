import type { IncomingMessage, ServerResponse } from "node:http";
import { applyCorsHeaders, handleCorsPreflight } from "../server/api-origin.js";
import {
  createTelegramClient,
  disconnectTelegramClient,
  isSameOrigin,
  readJsonBody,
  readTelegramSession,
  sendJson,
} from "../server/telegram.js";
import {
  deletePushSubscription,
  getWebPushPublicKey,
  hasPushSubscription,
  isAllowedPushEndpoint,
  isValidPushSubscription,
  savePushSubscription,
} from "../server/web-push.js";

type ApiRequest = IncomingMessage & { method?: string; body?: unknown };

export default async function handler(req: ApiRequest, res: ServerResponse) {
  if (handleCorsPreflight(req, res)) return;
  applyCorsHeaders(req, res);
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed." });
  }
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: "Request origin was rejected." });
  const contentType = req.headers["content-type"];
  if (typeof contentType !== "string" || !/^application\/json(?:\s*;|$)/i.test(contentType.trim())) {
    return sendJson(res, 415, { error: "Content-Type must be application/json." });
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "The request body is invalid." });
  }

  const session = readTelegramSession(req);
  if (!session) return sendJson(res, 401, { error: "Sign in to Telegram first." });

  let client: Awaited<ReturnType<typeof createTelegramClient>> | null = null;
  try {
    client = await createTelegramClient(session);
    if (!(await client.checkAuthorization())) return sendJson(res, 401, { error: "Sign in to Telegram first." });
    const me = await client.getMe();
    const accountId = String(me.id);
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "key") {
      return sendJson(res, 200, { publicKey: getWebPushPublicKey() });
    }
    if (action === "status") {
      if (!isAllowedPushEndpoint(body.endpoint)) return sendJson(res, 400, { error: "The push endpoint is invalid." });
      return sendJson(res, 200, { enabled: await hasPushSubscription(accountId, body.endpoint) });
    }
    if (action === "register") {
      if (!isValidPushSubscription(body.subscription)) return sendJson(res, 400, { error: "The push subscription is invalid." });
      await savePushSubscription(accountId, body.subscription);
      return sendJson(res, 200, { enabled: true });
    }
    if (action === "unregister") {
      if (!isAllowedPushEndpoint(body.endpoint)) return sendJson(res, 400, { error: "The push endpoint is invalid." });
      await deletePushSubscription(accountId, body.endpoint);
      return sendJson(res, 200, { enabled: false });
    }
    return sendJson(res, 400, { error: "The push action is invalid." });
  } catch {
    return sendJson(res, 503, { error: "Web Push is temporarily unavailable. Check the push configuration and try again." });
  } finally {
    await disconnectTelegramClient(client);
  }
}
