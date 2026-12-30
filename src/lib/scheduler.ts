import { CurveType, DurationUnit } from "@prisma/client";

export class SchedulingError extends Error {}

export interface ScheduleService {
  minUnits: number;
  maxUnits: number;
  supportsCustomLines: boolean;
}

export interface ScheduleRequest {
  totalUnits: number;
  durationValue: number;
  durationUnit: DurationUnit;
  curveType: CurveType;
  jitterPercent: number;
  customPayloadLines: string[];
  service: ScheduleService;
  startAt: Date;
  seed: string;
}

export interface GeneratedBatch {
  sequenceNumber: number;
  scheduledFor: Date;
  plannedUnits: number;
  customPayloadLines: string[];
  phase: number;
}

type Phase = { start: number; end: number; quota: number; phase: number; count?: number };

function seededRandom(seed: string) {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return () => {
    hash |= 0;
    hash = (hash + 0x6d2b79f5) | 0;
    let value = Math.imul(hash ^ (hash >>> 15), 1 | hash);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function phaseQuotas(total: number): number[] {
  const raw = [total * 0.6, total * 0.25, total * 0.15];
  const values = raw.map(Math.floor);
  let remainder = total - values.reduce((sum, value) => sum + value, 0);
  const order = [0, 1, 2].sort((a, b) => (raw[b] - values[b]) - (raw[a] - values[a]));
  for (let index = 0; remainder > 0; index = (index + 1) % 3) {
    values[order[index]] += 1;
    remainder -= 1;
  }
  return values;
}

function compressPhases(total: number, minUnits: number): Phase[] {
  const boundaries = [0, 0.25, 0.6, 1];
  const phases = phaseQuotas(total).map((quota, index) => ({
    start: boundaries[index], end: boundaries[index + 1], quota, phase: index + 1,
  }));
  for (let index = phases.length - 1; index >= 0 && phases.length > 1; index -= 1) {
    if (phases[index].quota >= minUnits) continue;
    const target = index > 0 ? index - 1 : 1;
    const removed = phases[index];
    phases.splice(index, 1);
    const actualTarget = index > 0 ? target : 0;
    phases[actualTarget].quota += removed.quota;
    phases[actualTarget].start = Math.min(phases[actualTarget].start, removed.start);
    phases[actualTarget].end = Math.max(phases[actualTarget].end, removed.end);
    index = phases.length;
  }
  return phases;
}

function allocateUnits(total: number, count: number, min: number, max: number, weights: number[]) {
  if (count < 1 || total < count * min || total > count * max) {
    throw new SchedulingError("The units cannot be divided within this service's batch limits.");
  }
  const values = Array<number>(count).fill(min);
  let remaining = total - count * min;
  let active = values.map((_, index) => index);

  while (remaining > 0 && active.length) {
    const weightSum = active.reduce((sum, index) => sum + weights[index], 0);
    let consumed = 0;
    let capped = false;
    for (const index of active) {
      const capacity = max - values[index];
      const share = remaining * (weights[index] / weightSum);
      if (share >= capacity) {
        values[index] = max;
        consumed += capacity;
        capped = true;
      }
    }
    if (capped) {
      remaining -= consumed;
      active = active.filter((index) => values[index] < max);
      continue;
    }
    for (const index of active) values[index] += remaining * (weights[index] / weightSum);
    remaining = 0;
  }

  const units = values.map((value) => Math.min(max, Math.floor(value)));
  let difference = total - units.reduce((sum, value) => sum + value, 0);
  const fractions = units.map((_, index) => index).sort((a, b) =>
    (values[b] - units[b]) - (values[a] - units[a]));
  while (difference > 0) {
    let changed = false;
    for (const index of fractions) {
      if (difference > 0 && units[index] < max) {
        units[index] += 1;
        difference -= 1;
        changed = true;
      }
    }
    if (!changed) throw new SchedulingError("Unable to reconcile batch quantities.");
  }
  while (difference < 0) {
    let changed = false;
    for (const index of [...fractions].reverse()) {
      if (difference < 0 && units[index] > min) {
        units[index] -= 1;
        difference += 1;
        changed = true;
      }
    }
    if (!changed) throw new SchedulingError("Unable to reconcile batch quantities.");
  }
  return units;
}

function unitWeights(count: number, jitter: number, random: () => number, frontLoaded: boolean) {
  return Array.from({ length: count }, (_, index) => {
    const decay = frontLoaded && count > 1 ? 1 - 0.3 * (index / (count - 1)) : 1;
    const randomized = 1 + (random() * 2 - 1) * (jitter / 100);
    return Math.max(0.001, decay * randomized);
  });
}

function constrainedTimes(ideals: number[], start: number, end: number, gap: number,
  jitterLimit: number, random: () => number) {
  let times = ideals.map((ideal) => ideal + (random() * 2 - 1) * jitterLimit);
  times = times.map((time) => Math.max(start, Math.min(end, time)));
  // Batch #1 is always scheduled at the schedule start so it can dispatch on the next worker tick.
  if (times.length) times[0] = start;
  for (let index = 1; index < times.length; index += 1) {
    times[index] = Math.max(times[index], times[index - 1] + gap);
  }
  if (times[times.length - 1] > end) {
    times[times.length - 1] = end;
    for (let index = times.length - 2; index >= 0; index -= 1) {
      times[index] = Math.min(times[index], times[index + 1] - gap);
    }
  }
  times = times.map(Math.round);
  for (let index = 1; index < times.length; index += 1) {
    times[index] = Math.max(times[index], times[index - 1] + gap);
  }
  if (times[times.length - 1] > end) {
    times[times.length - 1] = end;
    for (let index = times.length - 2; index >= 0; index -= 1) {
      times[index] = Math.min(times[index], times[index + 1] - gap);
    }
  }
  if (times[0] < start || times.some((time, index) => index > 0 && time - times[index - 1] < gap)) {
    throw new SchedulingError("The selected duration is too short for the required batch spacing.");
  }
  return times;
}

export function durationMinutes(value: number, unit: DurationUnit) {
  return value * (unit === DurationUnit.days ? 1440 : unit === DurationUnit.hours ? 60 : 1);
}

export function generateSchedule(input: ScheduleRequest): GeneratedBatch[] {
  const { minUnits, maxUnits, supportsCustomLines } = input.service;
  if (!Number.isInteger(minUnits) || !Number.isInteger(maxUnits) || minUnits < 1 || maxUnits < minUnits) {
    throw new SchedulingError("This service has invalid batch limits.");
  }
  if (input.totalUnits < minUnits) {
    throw new SchedulingError(`Total units must be at least ${minUnits} for this service.`);
  }
  if (supportsCustomLines) {
    if (input.customPayloadLines.length !== input.totalUnits || input.customPayloadLines.some((line) => !line.trim())) {
      throw new SchedulingError("Provide exactly one non-empty custom text line per unit.");
    }
  } else if (input.customPayloadLines.length > 0) {
    throw new SchedulingError("This service does not accept custom text lines.");
  }
  const totalMinutes = durationMinutes(input.durationValue, input.durationUnit);
  const totalMs = totalMinutes * 60_000;
  const start = input.startAt.getTime();
  const end = start + totalMs;
  if (!Number.isFinite(start) || totalMinutes < 1) throw new SchedulingError("Enter a valid duration.");
  const minGap = (input.durationUnit === DurationUnit.minutes ? 1 : 5) * 60_000;
  const maxGap = (input.durationUnit === DurationUnit.minutes ? 2 : 15) * 60_000;
  const timeCapacity = Math.floor(totalMs / minGap) + 1;
  const minimumByMax = Math.ceil(input.totalUnits / maxUnits);
  if (minimumByMax > timeCapacity) {
    throw new SchedulingError("The duration is too short to deliver these units without exceeding the service maximum.");
  }
  const random = seededRandom(input.seed);
  const frontLoaded = input.curveType === CurveType.front_loaded;
  let phases: Phase[];
  if (frontLoaded) {
    phases = compressPhases(input.totalUnits, minUnits);
    for (const phase of phases) {
      const quantityCapacity = Math.floor(phase.quota / minUnits);
      const phaseTimeCapacity = Math.floor((totalMs * (phase.end - phase.start)) / minGap) + 1;
      const required = Math.ceil(phase.quota / maxUnits);
      phase.count = Math.min(quantityCapacity, phaseTimeCapacity);
      if (phase.count < required) {
        throw new SchedulingError("The Front-Loaded curve cannot fit this maximum batch size. Try Linear or a longer duration.");
      }
    }
    while (phases.reduce((sum, phase) => sum + (phase.count ?? 0), 0) > timeCapacity) {
      const candidates = phases.filter((phase) => (phase.count ?? 0) > Math.ceil(phase.quota / maxUnits));
      if (!candidates.length) throw new SchedulingError("The selected curve cannot fit this duration.");
      candidates.sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
      candidates[0].count = (candidates[0].count ?? 1) - 1;
    }
  } else {
    const count = Math.min(Math.floor(input.totalUnits / minUnits), timeCapacity);
    if (count < minimumByMax) throw new SchedulingError("No valid batch schedule is possible with these settings.");
    phases = [{ start: 0, end: 1, quota: input.totalUnits, phase: 1, count }];
  }
  const count = phases.reduce((sum, phase) => sum + (phase.count ?? 0), 0);
  const ideals: number[] = [];
  const quantities: number[] = [];
  const phaseNumbers: number[] = [];
  for (const phase of phases) {
    const phaseCount = phase.count ?? 1;
    const weights = unitWeights(phaseCount, input.jitterPercent, random, frontLoaded);
    const units = allocateUnits(phase.quota, phaseCount, minUnits, maxUnits, weights);
    for (let index = 0; index < phaseCount; index += 1) {
      const fraction = phaseCount === 1 ? 0.5 : index / (phaseCount - 1);
      ideals.push(start + totalMs * (phase.start + (phase.end - phase.start) * fraction));
      quantities.push(units[index]);
      phaseNumbers.push(phase.phase);
    }
  }
  const typicalGap = totalMs / Math.max(1, count - 1);
  const jitterLimit = Math.min(maxGap, typicalGap) * (input.jitterPercent / 100);
  const times = constrainedTimes(ideals, start, end, minGap, jitterLimit, random);
  let lineOffset = 0;
  return times.map((time, index) => {
    const plannedUnits = quantities[index];
    const customPayloadLines = supportsCustomLines
      ? input.customPayloadLines.slice(lineOffset, lineOffset + plannedUnits) : [];
    lineOffset += plannedUnits;
    return {
      sequenceNumber: index + 1, scheduledFor: new Date(time), plannedUnits,
      customPayloadLines, phase: phaseNumbers[index],
    };
  });
}
