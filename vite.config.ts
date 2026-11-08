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
  if (mode === "development") {
    const env = loadEnv(mode, process.cwd(), "");
    for (const key of serverEnvironmentKeys) {
      if (!process.env[key] && env[key]) process.env[key] = env[key];
    }
  }

  return {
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
