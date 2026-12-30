import { describe, expect, it } from "vitest";
import { hasValidRequestOrigin } from "@/lib/origin";

const railwayUrl = "http://amax-dispatcher.railway.internal/api/providers";
const publicOrigin = "https://amax-dispatcher-production.up.railway.app";

function headers(entries: Record<string, string>) {
  return new Headers(entries);
}

describe("proxy-aware request origin validation", () => {
  it("accepts the public Railway origin forwarded over an internal HTTP request", () => {
    expect(hasValidRequestOrigin(railwayUrl, headers({
      origin: publicOrigin,
      host: "amax-dispatcher.railway.internal",
      "x-forwarded-host": "amax-dispatcher-production.up.railway.app",
      "x-forwarded-proto": "https",
      "sec-fetch-site": "same-origin",
    }))).toBe(true);
  });

  it("accepts a custom public domain and a host-header fallback", () => {
    expect(hasValidRequestOrigin(railwayUrl, headers({
      origin: "https://dispatcher.example.com",
      "x-forwarded-host": "dispatcher.example.com",
    }))).toBe(true);
    expect(hasValidRequestOrigin(railwayUrl, headers({
      origin: publicOrigin, host: "amax-dispatcher-production.up.railway.app",
    }))).toBe(true);
  });

  it("trusts a browser same-origin assertion when proxy host metadata is inconsistent", () => {
    expect(hasValidRequestOrigin(railwayUrl, headers({
      origin: publicOrigin,
      host: "internal.only",
      "x-forwarded-host": "another.internal.only",
      "sec-fetch-site": "same-origin",
    }))).toBe(true);
  });

  it("rejects a different origin even when forwarded headers are present", () => {
    expect(hasValidRequestOrigin(railwayUrl, headers({
      origin: "https://attacker.example",
      "x-forwarded-host": "amax-dispatcher-production.up.railway.app",
    }))).toBe(false);
  });

  it("rejects cross-site and malformed origins", () => {
    expect(hasValidRequestOrigin(railwayUrl, headers({
      origin: publicOrigin, "sec-fetch-site": "cross-site",
    }))).toBe(false);
    expect(hasValidRequestOrigin(railwayUrl, headers({ origin: "null" }))).toBe(false);
  });

  it("allows non-browser server requests without an Origin header", () => {
    expect(hasValidRequestOrigin(railwayUrl, headers({}))).toBe(true);
  });
});
