import { CampaignStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { ApiError, protectedRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { campaignDto } from "@/lib/serializers";
import { campaignActionSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const POST = protectedRoute(async (request: NextRequest, context: Context) => {
  const { id } = await context.params;
  const { action } = campaignActionSchema.parse(await request.json());
  const campaign = await prisma.campaign.findUnique({ where: { id } });
  if (!campaign) throw new ApiError("Campaign not found.", 404);
  if (action === "pause") {
    if (campaign.status !== CampaignStatus.active) throw new ApiError("Only active campaigns can be paused.", 409);
    await prisma.campaign.update({ where: { id }, data: { status: CampaignStatus.paused } });
  } else if (action === "resume") {
    if (campaign.status !== CampaignStatus.paused) throw new ApiError("Only paused campaigns can be resumed.", 409);
    await prisma.campaign.update({ where: { id }, data: { status: CampaignStatus.active } });
  } else {
    if (campaign.status === CampaignStatus.completed || campaign.status === CampaignStatus.canceled) {
      throw new ApiError("This campaign is already closed.", 409);
    }
    await prisma.$transaction([
      prisma.campaign.update({ where: { id }, data: { status: CampaignStatus.canceled } }),
      prisma.scheduledBatch.updateMany({ where: { campaignId: id, status: "pending" }, data: { status: "canceled" } }),
    ]);
  }
  const updated = await prisma.campaign.findUniqueOrThrow({
    where: { id }, include: { service: { include: { provider: true } } },
  });
  return NextResponse.json({ campaign: campaignDto(updated) });
});
