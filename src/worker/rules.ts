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

export function canDispatchBatch(batch: WorkerBatchState | undefined, campaignStatus: CampaignStatus,
  now: Date, hasCollision: boolean) {
  return Boolean(batch && campaignStatus === CampaignStatus.active && batch.status === BatchStatus.pending &&
    batch.scheduledFor <= now && !hasCollision);
}
