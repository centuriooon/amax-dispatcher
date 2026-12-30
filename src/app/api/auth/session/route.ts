import { NextResponse } from "next/server";
import { protectedRoute } from "@/lib/api";

export const GET = protectedRoute(async () => NextResponse.json({ authenticated: true }));
