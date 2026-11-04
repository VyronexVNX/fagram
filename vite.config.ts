import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { telegramDevApiPlugin } from "./server/telegram-vite-plugin";

const serverEnvironmentKeys = [
  "TELEGRAM_API_ID",
  "TELEGRAM_API_HASH",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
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
    plugins: [
      react(),
      mode === "development" && componentTagger(),
      mode === "development" && telegramDevApiPlugin(),
    ].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
