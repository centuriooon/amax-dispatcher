import { BatchStatus, CampaignStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkProviderStatus, createProviderOrder, ProviderError } from "@/lib/provider";
import { canDispatchBatch, nextActionableBatch, nextDuePendingBatch } from "@/worker/rules";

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
  const errors: string[] = [];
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
      const message = providerError?.message ?? "Status polling failed. The worker will retry.";
      errors.push(`Batch #${batch.sequenceNumber} status poll failed: ${message}`);
      await prisma.scheduledBatch.updateMany({
        where: { id: batch.id, status: { in: [BatchStatus.submitted, BatchStatus.in_progress] } },
        data: {
          rawResponse: json(providerError?.rawResponse ?? { error: "Status polling failed" }),
          lastError: message,
        },
      });
    }
  }
  return { polled: batches.length, errors };
}

// Dispatch holds a target/service-scoped PostgreSQL lock through submission. Competing
// workers therefore observe the new in-flight order before making their own decision.
async function dispatchCampaign(campaignId: string): Promise<{ dispatched: boolean; error?: string }> {
  const initial = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!initial) return { dispatched: false };
  const lockKey = `${initial.serviceId}:${initial.targetUrl}`;
  const outcome: { dispatched: boolean; error?: string } = { dispatched: false };
  await prisma.$transaction(async (tx) => {
    // pg_advisory_xact_lock returns void, which $queryRaw cannot deserialize, so the
    // lock is taken with $executeRaw (it only reports the affected row count).
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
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
    const now = new Date();
    // Later batches may be submitted while earlier orders are still processing, up to
    // the service's in-flight limit. The limit is scoped to service + target so two
    // campaigns for the same link cannot exceed it either.
    const due = nextDuePendingBatch(campaign.batches, now);
    if (!due) return;
    const inFlight = await tx.scheduledBatch.count({
      where: {
        status: { in: [BatchStatus.submitted, BatchStatus.in_progress] },
        campaign: { serviceId: campaign.serviceId, targetUrl: campaign.targetUrl },
      },
    });
    if (!canDispatchBatch(due, campaign.status, now, inFlight, campaign.service.maxConcurrentOrders)) return;
    const sentAt = new Date();
    try {
      const result = await createProviderOrder(campaign.service.provider, campaign.service, {
        targetUrl: campaign.targetUrl,
        plannedUnits: due.plannedUnits,
        customPayloadLines: due.customPayloadLines,
      });
      await tx.scheduledBatch.update({
        where: { id: due.id },
        data: {
          status: BatchStatus.submitted, externalOrderId: result.orderId,
          actualSentAt: sentAt, rawResponse: json(result.rawResponse), lastError: null,
        },
      });
      outcome.dispatched = true;
    } catch (error) {
      const providerError = error instanceof ProviderError ? error : null;
      const message = providerError?.message ?? "Order submission failed. Review before retrying.";
      await tx.scheduledBatch.update({
        where: { id: due.id },
        data: {
          status: BatchStatus.failed, actualSentAt: sentAt,
          rawResponse: json(providerError?.rawResponse ?? { error: message }),
          lastError: message,
        },
      });
      await tx.campaign.update({ where: { id: campaign.id }, data: { status: CampaignStatus.error } });
      outcome.error = `Batch #${due.sequenceNumber} (${campaign.name}) submission failed: ${message}`;
    }
  }, { maxWait: 10_000, timeout: 30_000 });
  return outcome;
}

export interface WorkerTickResult {
  ran: boolean;
  startedAt: string;
  durationMs: number;
  polled: number;
  dispatched: number;
  errors: string[];
}

let running = false;
export async function runWorkerTick(): Promise<WorkerTickResult> {
  const startedAt = new Date();
  if (running) {
    return { ran: false, startedAt: startedAt.toISOString(), durationMs: 0, polled: 0, dispatched: 0, errors: [] };
  }
  running = true;
  const errors: string[] = [];
  let polled = 0;
  let dispatched = 0;
  try {
    const polling = await pollOutstanding();
    polled = polling.polled;
    errors.push(...polling.errors);
    const campaigns = await prisma.campaign.findMany({
      where: { status: CampaignStatus.active, batches: { some: {
        status: BatchStatus.pending, scheduledFor: { lte: new Date() },
      } } },
      select: { id: true }, orderBy: { createdAt: "asc" },
    });
    for (const campaign of campaigns) {
      try {
        const outcome = await dispatchCampaign(campaign.id);
        if (outcome.dispatched) dispatched += 1;
        if (outcome.error) errors.push(outcome.error);
      } catch (error) {
        // One failing campaign must not block dispatch for the rest of the queue.
        errors.push(`Campaign ${campaign.id} dispatch failed: ${error instanceof Error ? error.message : "Unknown error"}`);
      }
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Unknown dispatcher error.");
  } finally {
    running = false;
  }
  return {
    ran: true,
    startedAt: startedAt.toISOString(),
    durationMs: Date.now() - startedAt.getTime(),
    polled,
    dispatched,
    errors,
  };
}
