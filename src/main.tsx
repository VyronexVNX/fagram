import { Buffer } from "buffer";
import process from "process/browser";
import { createRoot } from "react-dom/client";
import "./index.css";

const root = document.getElementById("root")!;

// GramJS expects Node-like globals in the browser.
(globalThis as any).Buffer = (globalThis as any).Buffer || Buffer;
(globalThis as any).process = (globalThis as any).process || process;
(globalThis as any).global = globalThis;

function showStartupError(error: unknown) {
  const message = error instanceof Error ? `${error.message}\n\n${error.stack || ""}` : String(error);
  root.innerHTML = `<main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#0b1020;color:#f8fafc;font-family:system-ui"><section style="max-width:640px;border:1px solid #334155;border-radius:16px;padding:24px;background:#111827"><h1 style="margin:0 0 8px;font-size:20px">Fagram could not start</h1><p style="margin:0;color:#cbd5e1;line-height:1.6;white-space:pre-wrap">${message.replace(/[&<>\"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"': "&quot;", "'": "&#39;" })[character] ?? character)}</p></section></main>`;
}

import("./App.tsx")
  .then(({ default: App }) => createRoot(root).render(<App />))
  .catch(showStartupError);
