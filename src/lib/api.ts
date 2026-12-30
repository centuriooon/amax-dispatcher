import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { SchedulingError } from "@/lib/scheduler";
import { hasValidRequestOrigin } from "@/lib/origin";

export class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function requireApiAuth() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) throw new ApiError("Authentication required.", 401);
}

function checkOrigin(request: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  if (!hasValidRequestOrigin(request.url, request.headers)) {
    throw new ApiError("Cross-origin request rejected.", 403);
  }
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError || error instanceof SchedulingError) {
    return NextResponse.json({ error: error.message }, { status: error instanceof ApiError ? error.status : 400 });
  }
  if (error instanceof ZodError) {
    return NextResponse.json({
      error: error.issues[0]?.message ?? "Invalid request.",
      fields: error.flatten().fieldErrors,
    }, { status: 400 });
  }
  if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
    return NextResponse.json({ error: "That external service ID is already configured for this provider." }, { status: 409 });
  }
  console.error("Request failed:", error instanceof Error ? error.message : "Unknown error");
  return NextResponse.json({ error: "The server could not complete this request." }, { status: 500 });
}

export function protectedRoute<Args extends [NextRequest, ...unknown[]]>(
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args) => {
    try {
      await requireApiAuth();
      checkOrigin(args[0]);
      return await handler(...args);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
