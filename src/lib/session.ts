import { SignJWT } from "jose/jwt/sign";
import { jwtVerify } from "jose/jwt/verify";

export const SESSION_COOKIE = "amax_session";
const encoder = new TextEncoder();

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  return encoder.encode(value);
}

export async function createSessionToken() {
  return new SignJWT({ role: "team" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("shared-dashboard")
    .setIssuer("amax-dispatcher")
    .setAudience("amax-dashboard")
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
}

export async function verifySessionToken(token?: string) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: "amax-dispatcher",
      audience: "amax-dashboard",
    });
    return payload.sub === "shared-dashboard" ? payload : null;
  } catch {
    return null;
  }
}
