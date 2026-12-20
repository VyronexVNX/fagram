import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { telegramDevApi } from "./vite.telegram-dev";

const serverEnvironmentKeys = [
  "TELEGRAM_API_ID",
  "TELEGRAM_API_HASH",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
  "BRAVE_SEARCH_API_KEY",
  "GOOGLE_CUSTOM_SEARCH_API_KEY",
  "GOOGLE_CUSTOM_SEARCH_ENGINE_ID",
] as const;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  if (mode === "development") {
    for (const key of serverEnvironmentKeys) {
      if (!process.env[key] && env[key]) process.env[key] = env[key];
    }
  }

  // Env files are synced by the host, which restarts the dev server itself.
  // Disabling Vite's own env loading keeps it from restarting a second server
  // on every sync, so we inject the client-visible values directly instead.
  const clientEnvDefines = Object.fromEntries(
    Object.entries(env)
      .filter(([key]) => key.startsWith("VITE_"))
      .map(([key, value]) => [`import.meta.env.${key}`, JSON.stringify(value)]),
  );

  return {
    envFile: false,
    define: clientEnvDefines,
    server: {
      host: "::",
      port: 8080,
      allowedHosts: [".vercel.run"],
      hmr: {
        overlay: false,
      },
    },
    plugins: [react(), telegramDevApi(), mode === "development" && componentTagger()].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
