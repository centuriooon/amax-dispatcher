import { NextRequest, NextResponse } from "next/server";
import { ApiError, protectedRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { campaignDto } from "@/lib/serializers";

type Context = { params: Promise<{ id: string }> };

export const GET = protectedRoute(async (_request: NextRequest, context: Context) => {
  const { id } = await context.params;
  const campaign = await prisma.campaign.findUnique({
    where: { id },
    include: {
      service: { include: { provider: true } },
      batches: { orderBy: { sequenceNumber: "asc" } },
    },
  });
  if (!campaign) throw new ApiError("Campaign not found.", 404);
  return NextResponse.json({ campaign: campaignDto(campaign) });
});
