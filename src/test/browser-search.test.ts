import type { IncomingMessage, ServerResponse } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "../../api/browser-search";

type TestResponse = ServerResponse & { body: string; headers: Map<string, string> };

function makeRequest(url: string, method = "GET") {
  return {
    method,
    url,
    headers: { host: "localhost" },
    socket: { remoteAddress: "127.0.0.41" },
  } as unknown as IncomingMessage;
}

function makeResponse() {
  const headers = new Map<string, string>();
  const response = {
    statusCode: 200,
    body: "",
    headers,
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
      return response;
    },
    end(body = "") {
      response.body = body;
      return response;
    },
  };
  return response as unknown as TestResponse;
}

describe("browser search API", () => {
  beforeEach(() => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "server-only-test-key");
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("calls Brave server-side and returns only normalized result fields", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        web: {
          results: [{
            title: "Example result",
            url: "https://example.com/article",
            description: "A <b>safe</b> result snippet.",
          }],
        },
      }),
    } as Response);
    const response = makeResponse();

    await handler(makeRequest("/api/browser-search?q=sample&provider=brave"), response);

    expect(response.statusCode).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(fetch).toHaveBeenCalledOnce();
    const [requestUrl, options] = vi.mocked(fetch).mock.calls[0];
    expect(String(requestUrl)).toContain("q=sample");
    expect((options?.headers as Record<string, string>)["X-Subscription-Token"]).toBe("server-only-test-key");
    expect(response.body).not.toContain("server-only-test-key");
    expect(JSON.parse(response.body)).toEqual({
      provider: "brave",
      results: [{
        title: "Example result",
        url: "https://example.com/article",
        snippet: "A safe result snippet.",
      }],
    });
  });

  it("rejects empty queries before calling the provider", async () => {
    const response = makeResponse();

    await handler(makeRequest("/api/browser-search?q=%20"), response);

    expect(response.statusCode).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires the Google Custom Search engine ID", async () => {
    vi.stubEnv("GOOGLE_CUSTOM_SEARCH_API_KEY", "google-test-key");
    vi.stubEnv("GOOGLE_CUSTOM_SEARCH_ENGINE_ID", "");
    const response = makeResponse();

    await handler(makeRequest("/api/browser-search?q=sample&provider=google"), response);

    expect(response.statusCode).toBe(503);
    expect(JSON.parse(response.body).error).toContain("search-engine ID");
    expect(fetch).not.toHaveBeenCalled();
  });
});
