import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { protectedRoute } from "@/lib/api";
import { createPreparedCampaign } from "@/lib/create-campaign";
import { prepareCampaign } from "@/lib/preview";
import { prisma } from "@/lib/prisma";
import { campaignDto } from "@/lib/serializers";

export const POST = protectedRoute(async (request: NextRequest) => {
  const { tokens } = z.object({ tokens: z.array(z.string().min(1)).min(1).max(25) }).parse(await request.json());
  const prepared = [];
  for (const token of tokens) prepared.push(await prepareCampaign(token));
  const campaigns = await prisma.$transaction(prepared.map((campaign) => createPreparedCampaign(campaign)));
  return NextResponse.json({ campaigns: campaigns.map(campaignDto) }, { status: 201 });
});
