import { describe, expect, it } from "vitest";
import { isAllowedPushEndpoint, isValidPushSubscription } from "../../server/web-push";

describe("Web Push subscription validation", () => {
  it("accepts supported HTTPS push service endpoints", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
  });

  it("rejects non-HTTPS and untrusted endpoints to prevent server-side requests to arbitrary hosts", () => {
    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isAllowedPushEndpoint("https://127.0.0.1/admin")).toBe(false);
    expect(isAllowedPushEndpoint("https://attacker.example/collect")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com.attacker.example/collect")).toBe(false);
  });

  it("requires an allowed endpoint and bounded encryption keys", () => {
    expect(isValidPushSubscription({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      keys: { p256dh: "x".repeat(40), auth: "y".repeat(24) },
    })).toBe(true);
    expect(isValidPushSubscription({
      endpoint: "https://attacker.example/collect",
      keys: { p256dh: "x".repeat(40), auth: "y".repeat(24) },
    })).toBe(false);
    expect(isValidPushSubscription({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      keys: { p256dh: "short", auth: "short" },
    })).toBe(false);
  });
});
