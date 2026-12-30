import { Campaign, ScheduledBatch, Service, Provider } from "@prisma/client";

export function serviceDto(service: Service & { provider?: Provider }) {
  return {
    id: service.id,
    providerId: service.providerId,
    providerName: service.provider?.name,
    category: service.category,
    friendlyName: service.friendlyName,
    externalServiceId: service.externalServiceId,
    minUnits: service.minUnits,
    maxUnits: service.maxUnits,
    supportsCustomLines: service.supportsCustomLines,
    supportsRefill: service.supportsRefill,
    maxConcurrentOrders: service.maxConcurrentOrders,
  };
}

export function batchDto(batch: ScheduledBatch, includeLines = false) {
  return {
    id: batch.id,
    sequenceNumber: batch.sequenceNumber,
    scheduledFor: batch.scheduledFor.toISOString(),
    plannedUnits: batch.plannedUnits,
    externalOrderId: batch.externalOrderId,
    externalRefillId: batch.externalRefillId,
    refillStatus: batch.refillStatus,
    status: batch.status,
    rawResponse: batch.rawResponse,
    actualSentAt: batch.actualSentAt?.toISOString() ?? null,
    lastError: batch.lastError,
    customPayloadLines: includeLines ? batch.customPayloadLines : undefined,
  };
}

export function campaignDto(campaign: Campaign & {
  service: Service & { provider?: Provider };
  batches?: ScheduledBatch[];
}) {
  return {
    id: campaign.id,
    name: campaign.name,
    targetUrl: campaign.targetUrl,
    serviceId: campaign.serviceId,
    service: serviceDto(campaign.service),
    totalUnits: campaign.totalUnits,
    completedUnits: campaign.completedUnits,
    durationValue: campaign.durationValue,
    durationUnit: campaign.durationUnit,
    curveType: campaign.curveType,
    jitterPercent: campaign.jitterPercent,
    customLineCount: campaign.customPayloadLines.length,
    status: campaign.status,
    createdAt: campaign.createdAt.toISOString(),
    updatedAt: campaign.updatedAt.toISOString(),
    batches: campaign.batches?.map((batch) => batchDto(batch)),
  };
}
