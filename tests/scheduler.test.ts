import { describe, expect, it } from "vitest";
import { CurveType, DurationUnit } from "@prisma/client";
import { generateSchedule, ScheduleRequest, SchedulingError } from "@/lib/scheduler";

const startAt = new Date("2026-01-01T00:00:00.000Z");
function input(patch: Partial<ScheduleRequest> = {}): ScheduleRequest {
  return {
    totalUnits: 1000, durationValue: 2, durationUnit: DurationUnit.hours,
    curveType: CurveType.linear, jitterPercent: 20, customPayloadLines: [],
    service: { minUnits: 10, maxUnits: 100, supportsCustomLines: false },
    startAt, seed: "2b954b1a-8097-4f37-9e2b-a12e5f0c31c0", ...patch,
  };
}
function expectValid(batches: ReturnType<typeof generateSchedule>, request: ScheduleRequest) {
  expect(batches.reduce((sum, batch) => sum + batch.plannedUnits, 0)).toBe(request.totalUnits);
  const end = request.startAt.getTime() + request.durationValue *
    (request.durationUnit === DurationUnit.days ? 1440 : request.durationUnit === DurationUnit.hours ? 60 : 1) * 60_000;
  const gap = (request.durationUnit === DurationUnit.minutes ? 1 : 5) * 60_000;
  batches.forEach((batch, index) => {
    expect(batch.plannedUnits).toBeGreaterThanOrEqual(request.service.minUnits);
    expect(batch.plannedUnits).toBeLessThanOrEqual(request.service.maxUnits);
    expect(batch.scheduledFor.getTime()).toBeGreaterThanOrEqual(request.startAt.getTime());
    expect(batch.scheduledFor.getTime()).toBeLessThanOrEqual(end);
    if (index) expect(batch.scheduledFor.getTime() - batches[index - 1].scheduledFor.getTime()).toBeGreaterThanOrEqual(gap);
    expect(batch.sequenceNumber).toBe(index + 1);
  });
}

describe("schedule generator", () => {
  it("creates exact bounded linear batches with minimum spacing", () => {
    const request = input();
    const batches = generateSchedule(request);
    expect(batches).toHaveLength(25);
    expectValid(batches, request);
  });

  it("schedules batch #1 at the schedule start even with maximum jitter", () => {
    for (const curveType of [CurveType.linear, CurveType.front_loaded]) {
      const request = input({ curveType, jitterPercent: 100 });
      const batches = generateSchedule(request);
      expect(batches[0].scheduledFor).toEqual(startAt);
      expectValid(batches, request);
    }
  });

  it("is deterministic for the same seed and start time", () => {
    const request = input({ curveType: CurveType.front_loaded });
    expect(generateSchedule(request)).toEqual(generateSchedule(request));
  });

  it("uses exact even quantities and endpoints when jitter is disabled", () => {
    const request = input({ jitterPercent: 0, service: { minUnits: 10, maxUnits: 1000, supportsCustomLines: false } });
    const batches = generateSchedule(request);
    expect(new Set(batches.map((batch) => batch.plannedUnits))).toEqual(new Set([40]));
    expect(batches[0].scheduledFor).toEqual(startAt);
    expect(batches.at(-1)!.scheduledFor).toEqual(new Date("2026-01-01T02:00:00.000Z"));
  });

  it("preserves 60/25/15 phase totals when all phases are viable", () => {
    const request = input({ curveType: CurveType.front_loaded, durationValue: 2,
      durationUnit: DurationUnit.days, service: { minUnits: 1, maxUnits: 1000, supportsCustomLines: false } });
    const batches = generateSchedule(request);
    expectValid(batches, request);
    for (const phase of [1, 2, 3]) {
      const expected = phase === 1 ? 600 : phase === 2 ? 250 : 150;
      expect(batches.filter((batch) => batch.phase === phase)
        .reduce((sum, batch) => sum + batch.plannedUnits, 0)).toBe(expected);
    }
  });

  it("compresses undersized front-loaded phases automatically", () => {
    const request = input({ totalUnits: 30, curveType: CurveType.front_loaded,
      service: { minUnits: 10, maxUnits: 1000, supportsCustomLines: false } });
    const batches = generateSchedule(request);
    expect(batches.length).toBeLessThan(3);
    expectValid(batches, request);
  });

  it("uses one-minute minimum spacing for minute-based durations", () => {
    const request = input({ totalUnits: 100, durationValue: 10, durationUnit: DurationUnit.minutes,
      service: { minUnits: 1, maxUnits: 1000, supportsCustomLines: false } });
    const batches = generateSchedule(request);
    expect(batches).toHaveLength(11);
    expectValid(batches, request);
  });

  it("splits custom lines in order without duplication", () => {
    const lines = Array.from({ length: 15 }, (_, index) => `Line ${index + 1}`);
    const request = input({ totalUnits: 15, customPayloadLines: lines, curveType: CurveType.front_loaded,
      service: { minUnits: 1, maxUnits: 1000, supportsCustomLines: true } });
    const batches = generateSchedule(request);
    expect(batches.flatMap((batch) => batch.customPayloadLines)).toEqual(lines);
    expectValid(batches, request);
  });

  it("rejects infeasible maximum-unit and custom-line configurations", () => {
    expect(() => generateSchedule(input({ durationValue: 5, durationUnit: DurationUnit.minutes })))
      .toThrow(SchedulingError);
    expect(() => generateSchedule(input({ totalUnits: 2, customPayloadLines: ["one"],
      service: { minUnits: 1, maxUnits: 100, supportsCustomLines: true } })))
      .toThrow("exactly one non-empty custom text line");
  });
});
