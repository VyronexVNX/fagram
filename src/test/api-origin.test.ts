import type { IncomingMessage } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyCorsHeaders, getTrustedOrigin, handleCorsPreflight, isSameOrigin } from "../../server/api-origin";

function request(origin: string | undefined, method = "POST", host = "fagram.vercel.app") {
  return {
    method,
    headers: {
      host,
      ...(origin === undefined ? {} : { origin }),
    },
  } as unknown as IncomingMessage & { method: string };
}

function response() {
  const headers = new Map<string, unknown>();
  const res = {
    statusCode: 200,
    ended: false,
    setHeader(name: string, value: unknown) {
      headers.set(name.toLowerCase(), value);
      return res;
    },
    getHeader(name: string) {
      return headers.get(name.toLowerCase());
    },
    end() {
      res.ended = true;
      return res;
    },
  };
  return { res, headers };
}

describe("API origin policy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts same-origin web requests", () => {
    expect(getTrustedOrigin(request("https://fagram.vercel.app"))).toBe("https://fagram.vercel.app");
    expect(isSameOrigin(request("https://fagram.vercel.app"))).toBe(true);
  });

  it("accepts the packaged Capacitor app origins", () => {
    expect(getTrustedOrigin(request("https://fagram"))).toBe("https://fagram");
    expect(getTrustedOrigin(request("capacitor://fagram"))).toBe("capacitor://fagram");
  });

  it("rejects missing, opaque, lookalike, and unrelated origins", () => {
    expect(isSameOrigin(request(undefined))).toBe(false);
    expect(isSameOrigin(request("null"))).toBe(false);
    expect(isSameOrigin(request("https://fagram.vercel.app.attacker.example"))).toBe(false);
    expect(isSameOrigin(request("https://fagram.attacker.example"))).toBe(false);
    expect(isSameOrigin(request("https://evil.example"))).toBe(false);
  });

  it("adds credentialed CORS headers only for trusted origins", () => {
    const allowed = response();
    applyCorsHeaders(request("https://fagram"), allowed.res);
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://fagram");
    expect(allowed.headers.get("access-control-allow-credentials")).toBe("true");
    expect(allowed.headers.get("vary")).toBe("Origin");

    const denied = response();
    applyCorsHeaders(request("https://evil.example"), denied.res);
    expect(denied.headers.has("access-control-allow-origin")).toBe(false);
  });

  it("answers trusted preflight requests without invoking the endpoint", () => {
    const { res, headers } = response();
    expect(handleCorsPreflight(request("https://fagram", "OPTIONS"), res)).toBe(true);
    expect(res.statusCode).toBe(204);
    expect(res.ended).toBe(true);
    expect(headers.get("access-control-allow-methods")).toContain("POST");
    expect(headers.get("access-control-allow-headers")).toContain("Content-Type");
  });

  it("rejects preflight requests from unrelated origins", () => {
    const { res } = response();
    expect(handleCorsPreflight(request("https://evil.example", "OPTIONS"), res)).toBe(true);
    expect(res.statusCode).toBe(403);
    expect(res.ended).toBe(true);
  });
});
