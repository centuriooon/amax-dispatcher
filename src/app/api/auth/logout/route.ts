import { NextResponse } from "next/server";
import { protectedRoute } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/session";

export const POST = protectedRoute(async () => {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, expires: new Date(0), path: "/" });
  return response;
});
