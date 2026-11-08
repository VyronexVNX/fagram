# Fagram: Your Real-Time Chat

Build my own telegram app that works in real-time, should have some exciting features and must work in real time, the app name is Fagram

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://fagram.lovable.app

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

## BNB Smart Chain wallet setup

The wallet connects to an EIP-1193 browser wallet (such as MetaMask) for account access and transaction signing. Fagram does not create custodial wallets or store private keys or recovery phrases. BNB balance reads use Infura's BSC Mainnet JSON-RPC endpoint.

Set `VITE_INFURA_BSC_API_KEY` in the local environment or deployment environment before building:

```sh
VITE_INFURA_BSC_API_KEY=your_rotated_infura_project_key
```

For Vercel, add it under **Project Settings → Environment Variables** and redeploy. Vite `VITE_` variables are included in browser assets and requests, so this is not a secret: restrict the Infura project key to the deployed site origins and required API/network in the Infura dashboard. The key previously pasted into chat should be rotated. Never put a private key or recovery phrase in an environment variable or this app.
