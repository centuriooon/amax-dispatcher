import { z } from "zod";
import { CampaignStatus, CurveType, DurationUnit, ServiceCategory } from "@prisma/client";

const httpUrl = z.string().trim().url("Enter a valid URL.").refine((value) => {
  const url = new URL(value);
  return url.protocol === "http:" || url.protocol === "https:";
}, "Only HTTP and HTTPS URLs are supported.");

export const providerCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  apiUrl: httpUrl,
  apiKey: z.string().trim().min(1).max(1000),
});
export const providerUpdateSchema = providerCreateSchema.extend({
  apiKey: z.string().trim().max(1000).optional().default(""),
});

export const serviceSchema = z.object({
  providerId: z.string().min(1),
  category: z.nativeEnum(ServiceCategory),
  friendlyName: z.string().trim().min(1).max(120),
  externalServiceId: z.coerce.number().int().positive(),
  minUnits: z.coerce.number().int().positive(),
  maxUnits: z.coerce.number().int().positive(),
  supportsCustomLines: z.boolean().default(false),
  supportsRefill: z.boolean().default(false),
  maxConcurrentOrders: z.coerce.number().int().min(1).max(100).default(1),
}).refine((value) => value.maxUnits >= value.minUnits, {
  message: "Maximum units must be greater than or equal to minimum units.",
  path: ["maxUnits"],
});

export const campaignInputSchema = z.object({
  name: z.string().trim().max(120).optional().default(""),
  targetUrl: httpUrl,
  serviceId: z.string().min(1),
  totalUnits: z.coerce.number().int().positive().max(2_000_000_000),
  durationValue: z.coerce.number().int().positive().max(10_000),
  durationUnit: z.nativeEnum(DurationUnit),
  curveType: z.nativeEnum(CurveType),
  jitterPercent: z.coerce.number().int().min(0).max(100).default(20),
  customPayloadLines: z.array(z.string().max(10_000)).max(2_000_000).default([]),
});
export type CampaignInput = z.infer<typeof campaignInputSchema>;

export const bundleInputSchema = z.object({
  targetUrl: httpUrl,
  rows: z.array(campaignInputSchema.omit({ targetUrl: true })).min(1).max(25),
});

export const categorySettingsSchema = z.object({
  labels: z.record(z.nativeEnum(ServiceCategory), z.string().trim().min(1).max(80)),
});

export const campaignActionSchema = z.object({
  action: z.enum(["pause", "resume", "cancel"]),
});

export const campaignQuerySchema = z.object({
  status: z.nativeEnum(CampaignStatus).optional(),
});
