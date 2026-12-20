import { describe, expect, it } from "vitest";
import { PRODUCTION_API_ORIGIN, resolveApiBaseUrl, resolveWebSocketUrl } from "@/lib/api";

describe("API base URL resolution", () => {
  it("keeps web requests same-origin by default", () => {
    expect(resolveApiBaseUrl(undefined, false)).toBe("");
    expect(resolveApiBaseUrl("", false)).toBe("");
  });

  it("points packaged native builds at the production backend by default", () => {
    expect(resolveApiBaseUrl(undefined, true)).toBe(PRODUCTION_API_ORIGIN);
  });

  it("accepts a configured HTTP(S) backend origin and strips its path", () => {
    expect(resolveApiBaseUrl("https://api.example.com/v1/", true)).toBe("https://api.example.com");
    expect(resolveApiBaseUrl("http://10.0.2.2:8080/", true)).toBe("http://10.0.2.2:8080");
  });

  it("ignores invalid or credentialed backend URLs", () => {
    expect(resolveApiBaseUrl("javascript:alert(1)", true)).toBe(PRODUCTION_API_ORIGIN);
    expect(resolveApiBaseUrl("https://user:pass@api.example.com", false)).toBe("");
  });

  it("builds secure WebSocket URLs for both web and native origins", () => {
    expect(resolveWebSocketUrl("", "https://fagram.vercel.app", "/api/telegram-ws")).toBe("wss://fagram.vercel.app/api/telegram-ws");
    expect(resolveWebSocketUrl(PRODUCTION_API_ORIGIN, "https://fagram", "api/telegram-ws")).toBe("wss://fagram.vercel.app/api/telegram-ws");
    expect(resolveWebSocketUrl("", "http://localhost:8080", "/api/telegram-ws")).toBe("ws://localhost:8080/api/telegram-ws");
  });
});
