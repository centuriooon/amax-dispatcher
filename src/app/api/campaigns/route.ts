import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { protectedRoute } from "@/lib/api";
import { createPreparedCampaign } from "@/lib/create-campaign";
import { prepareCampaign } from "@/lib/preview";
import { prisma } from "@/lib/prisma";
import { campaignDto } from "@/lib/serializers";
import { campaignQuerySchema } from "@/lib/validation";

export const GET = protectedRoute(async (request: NextRequest) => {
  const { status } = campaignQuerySchema.parse({ status: request.nextUrl.searchParams.get("status") || undefined });
  const campaigns = await prisma.campaign.findMany({
    where: status ? { status } : undefined,
    include: { service: { include: { provider: true } } },
    orderBy: { createdAt: "desc" }, take: 200,
  });
  return NextResponse.json({ campaigns: campaigns.map(campaignDto) });
});

export const POST = protectedRoute(async (request: NextRequest) => {
  const { token } = z.object({ token: z.string().min(1) }).parse(await request.json());
  const prepared = await prepareCampaign(token);
  const campaign = await createPreparedCampaign(prepared);
  return NextResponse.json({ campaign: campaignDto(campaign) }, { status: 201 });
});
