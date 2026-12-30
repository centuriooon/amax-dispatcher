import { describe, expect, it } from "vitest";
import { BatchStatus, CampaignStatus } from "@prisma/client";
import { canDispatchBatch, nextActionableBatch } from "@/worker/rules";

const due = new Date("2026-01-01T00:00:00Z");
const now = new Date("2026-01-01T00:01:00Z");
const batch = (sequenceNumber: number, status: BatchStatus, scheduledFor = due) =>
  ({ sequenceNumber, status, scheduledFor });

describe("worker collision rules", () => {
  it("selects the first unfinished batch in sequence order", () => {
    const batches = [batch(3, BatchStatus.pending), batch(1, BatchStatus.completed), batch(2, BatchStatus.in_progress)];
    expect(nextActionableBatch(batches)?.sequenceNumber).toBe(2);
  });

  it("blocks a later due batch while an earlier order is in flight", () => {
    const next = nextActionableBatch([batch(1, BatchStatus.submitted), batch(2, BatchStatus.pending)]);
    expect(next?.sequenceNumber).toBe(1);
    expect(canDispatchBatch(next, CampaignStatus.active, now, false)).toBe(false);
  });

  it("allows only an active, due, pending, collision-free batch", () => {
    const next = nextActionableBatch([batch(1, BatchStatus.completed), batch(2, BatchStatus.pending)]);
    expect(canDispatchBatch(next, CampaignStatus.active, now, false)).toBe(true);
    expect(canDispatchBatch(next, CampaignStatus.paused, now, false)).toBe(false);
    expect(canDispatchBatch(next, CampaignStatus.active, now, true)).toBe(false);
    expect(canDispatchBatch(next, CampaignStatus.active, new Date("2025-12-31T23:59:00Z"), false)).toBe(false);
  });

  it("does not skip failed batches or dispatch a completed campaign queue", () => {
    const failed = nextActionableBatch([batch(1, BatchStatus.failed), batch(2, BatchStatus.pending)]);
    expect(canDispatchBatch(failed, CampaignStatus.active, now, false)).toBe(false);
    expect(nextActionableBatch([batch(1, BatchStatus.completed), batch(2, BatchStatus.canceled)])).toBeUndefined();
  });
});
