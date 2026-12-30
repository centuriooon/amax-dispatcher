import { BatchStatus, CampaignStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkProviderStatus, createProviderOrder, ProviderError } from "@/lib/provider";
import { canDispatchBatch, nextActionableBatch } from "@/worker/rules";

function json(value: unknown): Prisma.InputJsonValue {
  try {
    return JSON.parse(JSON.stringify(value ?? { error: "Unknown provider error" })) as Prisma.InputJsonValue;
  } catch {
    return { error: "Provider response could not be serialized" };
  }
}

async function completeBatchIfOutstanding(batchId: string, rawResponse: unknown) {
  return prisma.$transaction(async (tx) => {
    const batch = await tx.scheduledBatch.findUnique({ where: { id: batchId } });
    if (!batch || (batch.status !== BatchStatus.submitted && batch.status !== BatchStatus.in_progress)) return;
    const changed = await tx.scheduledBatch.updateMany({
      where: { id: batchId, status: { in: [BatchStatus.submitted, BatchStatus.in_progress] } },
      data: { status: BatchStatus.completed, rawResponse: json(rawResponse), lastError: null },
    });
    if (!changed.count) return;
    await tx.campaign.update({
      where: { id: batch.campaignId }, data: { completedUnits: { increment: batch.plannedUnits } },
    });
    const remaining = await tx.scheduledBatch.count({
      where: { campaignId: batch.campaignId, status: { notIn: [BatchStatus.completed, BatchStatus.canceled] } },
    });
    if (remaining === 0) {
      await tx.campaign.updateMany({
        where: { id: batch.campaignId, status: { in: [CampaignStatus.active, CampaignStatus.paused] } },
        data: { status: CampaignStatus.completed },
      });
    }
  });
}

async function pollOutstanding() {
  const batches = await prisma.scheduledBatch.findMany({
    where: { status: { in: [BatchStatus.submitted, BatchStatus.in_progress] }, externalOrderId: { not: null } },
    include: { campaign: { include: { service: { include: { provider: true } } } } },
    orderBy: [{ campaignId: "asc" }, { sequenceNumber: "asc" }],
  });
  for (const batch of batches) {
    const provider = batch.campaign.service.provider;
    try {
      const result = await checkProviderStatus(provider, batch.externalOrderId!);
      if (result.status === "Completed") {
        await completeBatchIfOutstanding(batch.id, result.rawResponse);
      } else if (result.status === "Partial" || result.status === "Canceled") {
        const changed = await prisma.scheduledBatch.updateMany({
          where: { id: batch.id, status: { in: [BatchStatus.submitted, BatchStatus.in_progress] } },
          data: {
            status: BatchStatus.failed, rawResponse: json(result.rawResponse),
            lastError: `Provider reported ${result.status}.`,
          },
        });
        if (changed.count) await prisma.campaign.update({
          where: { id: batch.campaignId }, data: { status: CampaignStatus.error },
        });
      } else {
        await prisma.scheduledBatch.update({
          where: { id: batch.id },
          data: {
            status: result.status === "In progress" ? BatchStatus.in_progress : BatchStatus.submitted,
            rawResponse: json(result.rawResponse), lastError: null,
          },
        });
      }
    } catch (error) {
      const providerError = error instanceof ProviderError ? error : null;
      await prisma.scheduledBatch.updateMany({
        where: { id: batch.id, status: { in: [BatchStatus.submitted, BatchStatus.in_progress] } },
        data: {
          rawResponse: json(providerError?.rawResponse ?? { error: "Status polling failed" }),
          lastError: providerError?.message ?? "Status polling failed. The worker will retry.",
        },
      });
    }
  }
}

// Dispatch holds a target/service-scoped PostgreSQL lock through submission. Competing
// workers therefore observe the new in-flight order before making their own decision.
async function dispatchCampaign(campaignId: string) {
  const initial = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!initial) return;
  const lockKey = `${initial.serviceId}:${initial.targetUrl}`;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
    const campaign = await tx.campaign.findUnique({
      where: { id: campaignId },
      include: { service: { include: { provider: true } }, batches: { orderBy: { sequenceNumber: "asc" } } },
    });
    if (!campaign || campaign.status !== CampaignStatus.active) return;
    const next = nextActionableBatch(campaign.batches);
    if (!next) return;
    if (next.status === BatchStatus.failed) {
      await tx.campaign.update({ where: { id: campaign.id }, data: { status: CampaignStatus.error } });
      return;
    }
    if (!canDispatchBatch(next, campaign.status, new Date(), false)) return;
    const collision = await tx.scheduledBatch.findFirst({
      where: {
        status: { in: [BatchStatus.submitted, BatchStatus.in_progress] },
        campaign: { serviceId: campaign.serviceId, targetUrl: campaign.targetUrl },
      },
      select: { id: true },
    });
    if (!canDispatchBatch(next, campaign.status, new Date(), Boolean(collision))) return;
    const sentAt = new Date();
    try {
      const result = await createProviderOrder(campaign.service.provider, campaign.service, {
        targetUrl: campaign.targetUrl,
        plannedUnits: next.plannedUnits,
        customPayloadLines: next.customPayloadLines,
      });
      await tx.scheduledBatch.update({
        where: { id: next.id },
        data: {
          status: BatchStatus.submitted, externalOrderId: result.orderId,
          actualSentAt: sentAt, rawResponse: json(result.rawResponse), lastError: null,
        },
      });
    } catch (error) {
      const providerError = error instanceof ProviderError ? error : null;
      await tx.scheduledBatch.update({
        where: { id: next.id },
        data: {
          status: BatchStatus.failed, actualSentAt: sentAt,
          rawResponse: json(providerError?.rawResponse ?? { error: "Order submission failed" }),
          lastError: providerError?.message ?? "Order submission failed. Review before retrying.",
        },
      });
      await tx.campaign.update({ where: { id: campaign.id }, data: { status: CampaignStatus.error } });
    }
  }, { maxWait: 10_000, timeout: 30_000 });
}

let running = false;
export async function runWorkerTick() {
  if (running) return;
  running = true;
  try {
    await pollOutstanding();
    const campaigns = await prisma.campaign.findMany({
      where: { status: CampaignStatus.active, batches: { some: {
        status: BatchStatus.pending, scheduledFor: { lte: new Date() },
      } } },
      select: { id: true }, orderBy: { createdAt: "asc" },
    });
    for (const campaign of campaigns) await dispatchCampaign(campaign.id);
  } finally {
    running = false;
  }
}
