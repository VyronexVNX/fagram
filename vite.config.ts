import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { viteCommonjs } from "@originjs/vite-plugin-commonjs";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  cacheDir: ".vite-clean",
  server: {
    host: "::",
    port: 8080,
    allowedHosts: [".vercel.run"],
    hmr: {
      overlay: false,
    },
  },
  plugins: [viteCommonjs(), react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: [
      {
        find: /^util$/,
        replacement: path.resolve(__dirname, "./src/lib/telegram/util-shim.ts"),
      },
      {
        find: "@",
        replacement: path.resolve(__dirname, "./src"),
      },
    ],
  },
  define: {
    global: "globalThis",
  },
  optimizeDeps: {
    exclude: ["telegram"],
    include: ["buffer"],
    esbuildOptions: {
      define: { global: "globalThis" },
    },
  },
}));
