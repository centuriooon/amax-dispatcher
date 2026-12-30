import { beforeEach, describe, expect, it, vi } from "vitest";
import { BatchStatus, CampaignStatus } from "@prisma/client";
import { ProviderError } from "@/lib/provider";

const mocked = vi.hoisted(() => {
  const tx = {
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    campaign: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    scheduledBatch: {
      findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn(),
    },
  };
  const prisma = {
    $transaction: vi.fn(),
    campaign: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    scheduledBatch: {
      findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(),
      update: vi.fn(), updateMany: vi.fn(), count: vi.fn(),
    },
  };
  return { tx, prisma, createProviderOrder: vi.fn(), checkProviderStatus: vi.fn() };
});

vi.mock("@/lib/prisma", () => ({ prisma: mocked.prisma }));
vi.mock("@/lib/provider", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/provider")>();
  return { ...actual, createProviderOrder: mocked.createProviderOrder, checkProviderStatus: mocked.checkProviderStatus };
});

import { runWorkerTick } from "@/worker/dispatcher";

const provider = { id: "provider-1", name: "MTP", apiUrl: "https://provider.example/api/v2", apiKey: "secret-key" };
const service = {
  id: "service-1", providerId: provider.id, externalServiceId: 456,
  minUnits: 10, maxUnits: 100, supportsCustomLines: false, supportsRefill: false,
  maxConcurrentOrders: 1, provider,
};
const pendingBatch = {
  id: "batch-1", sequenceNumber: 1, scheduledFor: new Date(Date.now() - 60_000),
  plannedUnits: 50, status: BatchStatus.pending, customPayloadLines: [],
};
const campaign = {
  id: "campaign-1", name: "Test campaign", serviceId: service.id, targetUrl: "https://example.com/post",
  status: CampaignStatus.active, service, batches: [pendingBatch],
};
const outstandingBatch = {
  id: "batch-2", campaignId: campaign.id, sequenceNumber: 2, plannedUnits: 50,
  status: BatchStatus.submitted, externalOrderId: "777", campaign: { service },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocked.prisma.$transaction.mockImplementation(
    async (callback: (client: typeof mocked.tx) => Promise<unknown>) => callback(mocked.tx));
  mocked.prisma.scheduledBatch.findMany.mockResolvedValue([]);
  mocked.prisma.campaign.findMany.mockResolvedValue([{ id: campaign.id }]);
  mocked.prisma.campaign.findUnique.mockResolvedValue(campaign);
  mocked.tx.$executeRaw.mockResolvedValue(1);
  mocked.tx.campaign.findUnique.mockResolvedValue(campaign);
  mocked.tx.scheduledBatch.findFirst.mockResolvedValue(null);
  mocked.tx.scheduledBatch.update.mockResolvedValue({});
  mocked.tx.campaign.update.mockResolvedValue({});
  mocked.tx.scheduledBatch.count.mockResolvedValue(0);
});

describe("dispatcher tick", () => {
  it("takes the advisory lock with $executeRaw and submits the pending batch", async () => {
    mocked.createProviderOrder.mockResolvedValue({ orderId: "555", rawResponse: { order: 555 } });
    const result = await runWorkerTick();
    expect(result).toMatchObject({ ran: true, polled: 0, dispatched: 1, errors: [] });
    // pg_advisory_xact_lock returns void: $queryRaw would fail to deserialize it.
    expect(mocked.tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(mocked.tx.$queryRaw).not.toHaveBeenCalled();
    expect(mocked.createProviderOrder).toHaveBeenCalledWith(provider, service, {
      targetUrl: campaign.targetUrl, plannedUnits: pendingBatch.plannedUnits, customPayloadLines: [],
    });
    expect(mocked.tx.scheduledBatch.update).toHaveBeenCalledWith({
      where: { id: pendingBatch.id },
      data: expect.objectContaining({ status: BatchStatus.submitted, externalOrderId: "555" }),
    });
  });

  it("reports provider submission errors and marks the batch failed", async () => {
    mocked.createProviderOrder.mockRejectedValue(
      new ProviderError("Not enough funds", { error: "Not enough funds", httpStatus: 200 }));
    const result = await runWorkerTick();
    expect(result).toMatchObject({ ran: true, dispatched: 0 });
    expect(result.errors).toEqual(["Batch #1 (Test campaign) submission failed: Not enough funds"]);
    expect(mocked.tx.scheduledBatch.update).toHaveBeenCalledWith({
      where: { id: pendingBatch.id },
      data: expect.objectContaining({
        status: BatchStatus.failed, lastError: "Not enough funds",
        rawResponse: { error: "Not enough funds", httpStatus: 200 },
      }),
    });
    expect(mocked.tx.campaign.update).toHaveBeenCalledWith({
      where: { id: campaign.id }, data: { status: CampaignStatus.error },
    });
  });

  it("blocks the next due batch while the service in-flight limit is reached", async () => {
    mocked.tx.campaign.findUnique.mockResolvedValue({
      ...campaign,
      batches: [
        { ...pendingBatch, id: "batch-1", sequenceNumber: 1, status: BatchStatus.in_progress },
        { ...pendingBatch, id: "batch-2", sequenceNumber: 2 },
      ],
    });
    mocked.tx.scheduledBatch.count.mockResolvedValue(1);
    const result = await runWorkerTick();
    expect(result).toMatchObject({ ran: true, dispatched: 0, errors: [] });
    expect(mocked.createProviderOrder).not.toHaveBeenCalled();
  });

  it("submits a later due batch while an earlier order is in flight when capacity allows", async () => {
    mocked.tx.campaign.findUnique.mockResolvedValue({
      ...campaign,
      service: { ...service, maxConcurrentOrders: 2 },
      batches: [
        { ...pendingBatch, id: "batch-1", sequenceNumber: 1, status: BatchStatus.in_progress },
        { ...pendingBatch, id: "batch-2", sequenceNumber: 2, scheduledFor: new Date(Date.now() - 30_000) },
      ],
    });
    mocked.tx.scheduledBatch.count.mockResolvedValue(1);
    mocked.createProviderOrder.mockResolvedValue({ orderId: "556", rawResponse: { order: 556 } });
    const result = await runWorkerTick();
    expect(result).toMatchObject({ ran: true, dispatched: 1, errors: [] });
    expect(mocked.tx.scheduledBatch.update).toHaveBeenCalledWith({
      where: { id: "batch-2" },
      data: expect.objectContaining({ status: BatchStatus.submitted, externalOrderId: "556" }),
    });
  });

  it("polls outstanding orders and completes them when the provider reports Completed", async () => {
    mocked.prisma.scheduledBatch.findMany.mockResolvedValue([outstandingBatch]);
    mocked.checkProviderStatus.mockResolvedValue({ status: "Completed", rawResponse: { status: "Completed" } });
    mocked.tx.scheduledBatch.findUnique.mockResolvedValue(outstandingBatch);
    mocked.tx.scheduledBatch.updateMany.mockResolvedValue({ count: 1 });
    mocked.tx.scheduledBatch.count.mockResolvedValue(0);
    mocked.prisma.campaign.findMany.mockResolvedValue([]);
    const result = await runWorkerTick();
    expect(result).toMatchObject({ ran: true, polled: 1, dispatched: 0, errors: [] });
    expect(mocked.checkProviderStatus).toHaveBeenCalledWith(provider, "777");
    expect(mocked.tx.campaign.update).toHaveBeenCalledWith({
      where: { id: campaign.id }, data: { completedUnits: { increment: outstandingBatch.plannedUnits } },
    });
    expect(mocked.tx.campaign.updateMany).toHaveBeenCalledWith({
      where: { id: campaign.id, status: { in: [CampaignStatus.active, CampaignStatus.paused] } },
      data: { status: CampaignStatus.completed },
    });
  });
});
