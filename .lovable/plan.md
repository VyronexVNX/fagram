# Real Telegram Client (MTProto via GramJS)

Turn Fagram into an actual Telegram client — like Telegram Web — running against Telegram's servers using the user's own account.

## What the user will experience

1. **Sign in with phone number** → receive Telegram's SMS/app code → enter it → (if enabled) enter 2FA password.
2. **Their real chats load** — DMs, groups, channels — with real names, avatars, last messages, unread counts.
3. **Open any chat** → see real message history, send messages, receive new messages live.
4. Session persists across reloads (encrypted string in localStorage, scoped per browser).
5. **Sign out** terminates the Telegram session properly.

## What gets removed

- The current mock `conversations` / `messages` tables and hooks stop being the source of truth for chats. (Tables stay in DB, unused — safe to delete later.)
- The Telegram Login Widget / `telegram-auth` / `telegram-oidc` flow (that was only good for identifying users, not reading their chats). AuthPage becomes phone-based.
- Email/password signup UI (irrelevant for a Telegram client).

## Technical approach

**Library:** [`telegram`](https://www.npmjs.com/package/telegram) (GramJS) — the standard MTProto client, works in browser via WebSocket transport, ships its own crypto.

**Credentials:** `TELEGRAM_API_ID` / `TELEGRAM_API_HASH` are your app's public identifiers (not secrets — every Telegram client ships them). Exposed to the browser via `VITE_TELEGRAM_API_ID` / `VITE_TELEGRAM_API_HASH` in `.env`.

**Session storage:** GramJS `StringSession`. Saved in `localStorage` under `fagram_tg_session`. Contains the auth key — treated like a password, never sent to our backend.

**Files to add**
- `src/lib/telegram/client.ts` — singleton `TelegramClient` factory (connect / disconnect / getClient).
- `src/lib/telegram/auth.ts` — `sendCode(phone)`, `signIn(code, phoneCodeHash)`, `checkPassword(pw)`, `logout()`.
- `src/lib/telegram/dialogs.ts` — `listDialogs()`, `getMessages(peer, limit)`, `sendMessage(peer, text)`, `subscribeUpdates(cb)`.
- `src/hooks/useTelegram.ts` — session state, connection lifecycle, exposes `client`, `me`, `status`.
- `src/hooks/useDialogs.ts` — dialogs list + live updates.
- `src/hooks/useChatMessages.ts` — per-chat message history + live incoming/outgoing.
- `src/components/auth/PhoneLoginFlow.tsx` — 3-step wizard: phone → code → 2FA password.

**Files to change**
- `src/components/auth/AuthPage.tsx` → renders `PhoneLoginFlow` only.
- `src/pages/Index.tsx` → uses `useTelegram` for auth gate, `useDialogs` for sidebar, `useChatMessages` for the open chat.
- `src/components/chat/ChatSidebar.tsx` / `ChatArea.tsx` / `MessageBubble.tsx` → accept Telegram entity shapes (id as string/bigint, avatar as blob URL or initials, timestamps as Date).
- `.env` → add `VITE_TELEGRAM_API_ID`, `VITE_TELEGRAM_API_HASH` (public, safe).
- `vite.config.ts` → add `define: { global: 'globalThis' }` and `optimizeDeps.include: ['telegram']` (GramJS needs a global shim in browser).

**Files to remove/deprecate**
- `src/lib/telegramOAuth.ts`, `src/pages/AuthCallback.tsx`, `src/components/auth/TelegramLoginButton.tsx`.
- Edge functions `telegram-auth`, `telegram-oidc`, `telegram-api` are no longer called; can be deleted in a follow-up.

## Constraints / honest tradeoffs

- **Browser-only.** All Telegram traffic goes browser ↔ Telegram DC via WebSocket. No proxying through your backend.
- **First-time phone login is required.** Telegram has no way around this — that's how you prove account ownership.
- **Media (photos, videos, voice, files)** in chats will render as text placeholders in v1 (`[Photo]`, `[Video]`). Real thumbnail/media download is a follow-up because each media type needs its own downloader through `client.downloadMedia`.
- **Search, replies, reactions, stickers, calls, secret chats, edit/delete UI** — out of scope for v1. v1 = login, list chats, read history, send/receive text.
- **Bundle size** grows ~500KB gzip (GramJS + BigInt polyfill). Acceptable for a chat client.

## Rollout order

1. Install `telegram`, add env vars, patch Vite config.
2. Build client + auth helpers + hooks.
3. Build `PhoneLoginFlow` and wire into `AuthPage`.
4. Rewire `Index.tsx` + sidebar + chat area against GramJS.
5. Verify end-to-end: log in with your real number, see your chats, send a message to Saved Messages, see it arrive.

Ready to build this?
