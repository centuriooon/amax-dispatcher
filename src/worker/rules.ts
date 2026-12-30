import { BatchStatus, CampaignStatus } from "@prisma/client";

export interface WorkerBatchState {
  sequenceNumber: number;
  scheduledFor: Date;
  status: BatchStatus;
}

export function nextActionableBatch<T extends WorkerBatchState>(batches: T[]) {
  return [...batches].sort((a, b) => a.sequenceNumber - b.sequenceNumber).find((batch) =>
    batch.status !== BatchStatus.completed && batch.status !== BatchStatus.canceled);
}

/** First pending batch (in sequence order) whose scheduled time has arrived. */
export function nextDuePendingBatch<T extends WorkerBatchState>(batches: T[], now: Date) {
  return [...batches].sort((a, b) => a.sequenceNumber - b.sequenceNumber).find((batch) =>
    batch.status === BatchStatus.pending && batch.scheduledFor <= now);
}

export function canDispatchBatch(batch: WorkerBatchState | undefined, campaignStatus: CampaignStatus,
  now: Date, inFlight: number, maxConcurrentOrders: number) {
  return Boolean(batch && campaignStatus === CampaignStatus.active && batch.status === BatchStatus.pending &&
    batch.scheduledFor <= now && inFlight < Math.max(1, maxConcurrentOrders));
}
