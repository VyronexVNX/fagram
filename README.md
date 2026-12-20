# Fagram: Your Real-Time Chat

Build my own telegram app that works in real-time, should have some exciting features and must work in real time, the app name is Fagram

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://fagram.vercel.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/da1adf51-d580-4117-83d0-a3029c38c371).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: This code is yours. Push to `main` on GitHub and these changes sync back into Lovable.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Telegram account sign-in

Fagram signs in to an existing Telegram account with its phone number, the login code Telegram sends, and the account's two-step verification password if enabled. To enable sign-in, the app server needs Telegram API credentials:

1. Register an application at [my.telegram.org](https://my.telegram.org) and open **API development tools** to get its API ID and API hash.
2. Set `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` as server environment variables. For local development, put them in `.env.local`; for Vercel, add them under **Project Settings → Environment Variables** and redeploy.

These are server-only variables; do not use a `VITE_` prefix or expose the API hash in browser code. If sign-in reports that credentials are not configured, the app owner must add them to the server environment. Users can then enter their existing Telegram phone number on the sign-in screen; Fagram does not create a separate Telegram account.

## BNB Smart Chain wallet setup

The wallet connects to an EIP-1193 browser wallet (such as MetaMask) for account access and transaction signing. Fagram does not create custodial wallets or store private keys or recovery phrases. BNB balance reads use Infura's BSC Mainnet JSON-RPC endpoint.

Set `VITE_INFURA_BSC_API_KEY` in the local environment or deployment environment before building:

```sh
VITE_INFURA_BSC_API_KEY=your_rotated_infura_project_key
```

For Vercel, add it under **Project Settings → Environment Variables** and redeploy. Vite `VITE_` variables are included in browser assets and requests, so this is not a secret: restrict the Infura project key to the deployed site origins and required API/network in the Infura dashboard. The key previously pasted into chat should be rotated. Never put a private key or recovery phrase in an environment variable or this app.

## Android and iOS builds

Capacitor packages the built web app and loads it from the app-specific origin `https://fagram` on Android and `capacitor://fagram` on iOS. Those origins are trusted by the API for credentialed CORS and WebSocket requests.

Packaged builds call `https://fagram.vercel.app` by default. To test against another HTTPS deployment, set `VITE_API_BASE_URL` before building (for example `VITE_API_BASE_URL=https://staging.example.com`). Add any additional native origin to the server's comma-separated `FAGRAM_NATIVE_ORIGINS` allowlist. Production builds reject cleartext HTTP traffic.

```sh
npm run mobile:build
npm run mobile:android
```

Calls are available only in the clearly labelled `/preview` demo. The signed-in app does not present simulated calling. The wallet requires an injected EVM browser wallet and is hidden inside the bundled native app. Web Push is browser-only and is shown as unavailable inside the native app.
