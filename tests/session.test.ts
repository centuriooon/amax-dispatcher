import { describe, expect, it, vi } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/session";
import { verifyPassword } from "@/lib/password";

describe("authentication primitives", () => {
  it("issues and verifies a signed session", async () => {
    vi.stubEnv("SESSION_SECRET", "test-secret-that-is-longer-than-32-characters");
    const token = await createSessionToken();
    expect(await verifySessionToken(token)).toMatchObject({ sub: "shared-dashboard", role: "team" });
    expect(await verifySessionToken(`${token}invalid`)).toBeNull();
    expect(await verifySessionToken()).toBeNull();
    vi.unstubAllEnvs();
  });

  it("checks the configured password without returning credentials", () => {
    vi.stubEnv("APP_PASSWORD", "correct horse battery staple");
    expect(verifyPassword("correct horse battery staple")).toBe(true);
    expect(verifyPassword("wrong")).toBe(false);
    vi.unstubAllEnvs();
  });
});
