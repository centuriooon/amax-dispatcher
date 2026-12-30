import { NextRequest, NextResponse } from "next/server";
import { protectedRoute } from "@/lib/api";
import { makePreview } from "@/lib/preview";
import { bundleInputSchema } from "@/lib/validation";

export const POST = protectedRoute(async (request: NextRequest) => {
  const input = bundleInputSchema.parse(await request.json());
  const previews = [];
  for (const row of input.rows) previews.push(await makePreview({ ...row, targetUrl: input.targetUrl }));
  return NextResponse.json({ previews });
});
