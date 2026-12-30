import { describe, expect, it } from "vitest";
import { BatchStatus, CampaignStatus } from "@prisma/client";
import { canDispatchBatch, nextActionableBatch, nextDuePendingBatch } from "@/worker/rules";

const due = new Date("2026-01-01T00:00:00Z");
const now = new Date("2026-01-01T00:01:00Z");
const batch = (sequenceNumber: number, status: BatchStatus, scheduledFor = due) =>
  ({ sequenceNumber, status, scheduledFor });

describe("worker dispatch rules", () => {
  it("selects the first unfinished batch in sequence order", () => {
    const batches = [batch(3, BatchStatus.pending), batch(1, BatchStatus.completed), batch(2, BatchStatus.in_progress)];
    expect(nextActionableBatch(batches)?.sequenceNumber).toBe(2);
  });

  it("selects the earliest due pending batch in sequence order", () => {
    const later = new Date("2026-01-01T00:05:00Z");
    const batches = [batch(3, BatchStatus.pending), batch(1, BatchStatus.completed), batch(2, BatchStatus.pending)];
    expect(nextDuePendingBatch(batches, now)?.sequenceNumber).toBe(2);
    expect(nextDuePendingBatch([batch(1, BatchStatus.submitted), batch(2, BatchStatus.pending, later)], now)).toBeUndefined();
  });

  it("allows only an active, due, pending batch with free in-flight capacity", () => {
    const next = nextActionableBatch([batch(1, BatchStatus.completed), batch(2, BatchStatus.pending)]);
    expect(canDispatchBatch(next, CampaignStatus.active, now, 0, 1)).toBe(true);
    expect(canDispatchBatch(next, CampaignStatus.paused, now, 0, 1)).toBe(false);
    expect(canDispatchBatch(next, CampaignStatus.active, now, 1, 1)).toBe(false);
    expect(canDispatchBatch(next, CampaignStatus.active, now, 1, 2)).toBe(true);
    expect(canDispatchBatch(next, CampaignStatus.active, new Date("2025-12-31T23:59:00Z"), 0, 1)).toBe(false);
  });

  it("does not skip failed batches or dispatch a completed campaign queue", () => {
    const failed = nextActionableBatch([batch(1, BatchStatus.failed), batch(2, BatchStatus.pending)]);
    expect(failed?.sequenceNumber).toBe(1);
    expect(canDispatchBatch(failed, CampaignStatus.active, now, 0, 5)).toBe(false);
    expect(nextActionableBatch([batch(1, BatchStatus.completed), batch(2, BatchStatus.canceled)])).toBeUndefined();
  });
});
