import { NextRequest, NextResponse } from "next/server";
import { protectedRoute } from "@/lib/api";
import { makePreview } from "@/lib/preview";
import { campaignInputSchema } from "@/lib/validation";

export const POST = protectedRoute(async (request: NextRequest) => {
  const input = campaignInputSchema.parse(await request.json());
  return NextResponse.json({ preview: await makePreview(input) });
});
