import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { verifyPassword } from "@/lib/password";

const attempts = new Map<string, { count: number; resetAt: number }>();
const schema = z.object({ password: z.string().min(1).max(1000), next: z.string().optional() });

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const now = Date.now();
  const attempt = attempts.get(ip);
  if (attempt && attempt.resetAt > now && attempt.count >= 8) {
    return NextResponse.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });
  }
  try {
    const body = schema.parse(await request.json());
    if (!verifyPassword(body.password)) {
      attempts.set(ip, { count: (attempt?.resetAt && attempt.resetAt > now ? attempt.count : 0) + 1, resetAt: now + 60_000 });
      return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
    }
    attempts.delete(ip);
    const token = await createSessionToken();
    const response = NextResponse.json({
      redirectTo: body.next?.startsWith("/") && !body.next.startsWith("//") ? body.next : "/launch",
    });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "Enter your password." }, { status: 400 });
    console.error("Login failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Login is not configured correctly." }, { status: 500 });
  }
}
