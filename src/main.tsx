import { createRoot } from "react-dom/client";
import "./index.css";
import { isNativeApp } from "@/lib/api";

const root = document.getElementById("root")!;

if (!isNativeApp() && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.error("[Fagram] Service worker registration failed:", error);
    });
  });
}

function showStartupError(error: unknown) {
  const message = error instanceof Error ? `${error.message}\n\n${error.stack || ""}` : String(error);
  root.innerHTML = `<main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#ffffff;color:#162d5c;font-family:system-ui"><section style="max-width:640px;border:1px solid #d9e3f1;border-radius:16px;padding:24px;background:#f8fbff"><h1 style="margin:0 0 8px;font-size:20px">Fagram could not start</h1><p style="margin:0;color:#526481;line-height:1.6;white-space:pre-wrap">${message.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character)}</p></section></main>`;
}

import("./App.tsx")
  .then(({ default: App }) => createRoot(root).render(<App />))
  .catch(showStartupError);

