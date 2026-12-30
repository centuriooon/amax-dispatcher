import { randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api";
import { generateSchedule } from "@/lib/scheduler";
import { CampaignInput, campaignInputSchema } from "@/lib/validation";
import { safeTargetLabel } from "@/lib/utils";

const encoder = new TextEncoder();
const snapshotSchema = z.object({
  providerId: z.string(), externalServiceId: z.number(), minUnits: z.number(),
  maxUnits: z.number(), supportsCustomLines: z.boolean(), friendlyName: z.string(),
});
const payloadSchema = z.object({
  input: campaignInputSchema,
  snapshot: snapshotSchema,
  startAt: z.string().datetime(),
  seed: z.string().uuid(),
});
type PreviewPayload = z.infer<typeof payloadSchema>;

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters.");
  return encoder.encode(value);
}

async function signPreview(payload: PreviewPayload) {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" }).setIssuer("amax-preview")
    .setAudience("amax-campaign").setSubject(payload.input.serviceId)
    .setIssuedAt().setExpirationTime("30m").sign(secret());
}

export async function makePreview(input: CampaignInput) {
  const service = await prisma.service.findUnique({ where: { id: input.serviceId }, include: { provider: true } });
  if (!service) throw new ApiError("The selected service no longer exists.", 404);
  const payload: PreviewPayload = {
    input,
    snapshot: {
      providerId: service.providerId, externalServiceId: service.externalServiceId,
      minUnits: service.minUnits, maxUnits: service.maxUnits,
      supportsCustomLines: service.supportsCustomLines, friendlyName: service.friendlyName,
    },
    startAt: new Date().toISOString(), seed: randomUUID(),
  };
  const batches = generateSchedule({
    ...input, service, startAt: new Date(payload.startAt), seed: payload.seed,
  });
  const token = await signPreview(payload);
  return {
    token,
    batches: batches.map((batch) => ({ ...batch, scheduledFor: batch.scheduledFor.toISOString() })),
    summary: {
      batchCount: batches.length,
      totalUnits: input.totalUnits,
      startsAt: batches[0].scheduledFor.toISOString(),
      endsAt: batches[batches.length - 1].scheduledFor.toISOString(),
      minBatchUnits: Math.min(...batches.map((batch) => batch.plannedUnits)),
      maxBatchUnits: Math.max(...batches.map((batch) => batch.plannedUnits)),
    },
    service: { id: service.id, friendlyName: service.friendlyName, providerName: service.provider.name },
  };
}
export type CampaignPreview = Awaited<ReturnType<typeof makePreview>>;

export async function prepareCampaign(token: string) {
  let payload: PreviewPayload;
  try {
    const verified = await jwtVerify(token, secret(), { issuer: "amax-preview", audience: "amax-campaign" });
    payload = payloadSchema.parse(verified.payload);
  } catch {
    throw new ApiError("This preview has expired or is invalid. Refresh the preview before starting.", 409);
  }
  const service = await prisma.service.findUnique({ where: { id: payload.input.serviceId } });
  if (!service) throw new ApiError("The selected service no longer exists.", 409);
  const current = snapshotSchema.parse(service);
  if (JSON.stringify(current) !== JSON.stringify(payload.snapshot)) {
    throw new ApiError("The service configuration changed. Refresh the preview before starting.", 409);
  }
  const batches = generateSchedule({
    ...payload.input, service, startAt: new Date(payload.startAt), seed: payload.seed,
  });
  return {
    name: payload.input.name || `${service.friendlyName} · ${safeTargetLabel(payload.input.targetUrl)}`,
    targetUrl: payload.input.targetUrl,
    serviceId: service.id,
    totalUnits: payload.input.totalUnits,
    durationValue: payload.input.durationValue,
    durationUnit: payload.input.durationUnit,
    curveType: payload.input.curveType,
    jitterPercent: payload.input.jitterPercent,
    customPayloadLines: payload.input.customPayloadLines,
    batches,
  };
}
