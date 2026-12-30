import { Prisma } from "@prisma/client";
import { prepareCampaign } from "@/lib/preview";
import { prisma } from "@/lib/prisma";

export type PreparedCampaign = Awaited<ReturnType<typeof prepareCampaign>>;

export function createPreparedCampaign(input: PreparedCampaign, client: Prisma.TransactionClient | typeof prisma = prisma) {
  const { batches, ...campaign } = input;
  const now = new Date();
  return client.campaign.create({
    data: {
      ...campaign,
      status: "active",
      batches: {
        create: batches.map((batch, index) => ({
          sequenceNumber: batch.sequenceNumber,
          // Batch #1 is due immediately so the very next worker tick dispatches it.
          scheduledFor: index === 0 ? now : batch.scheduledFor,
          plannedUnits: batch.plannedUnits,
          customPayloadLines: batch.customPayloadLines,
        })),
      },
    },
    include: { service: { include: { provider: true } } },
  });
}
