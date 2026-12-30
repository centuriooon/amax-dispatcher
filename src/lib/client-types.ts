export type ServiceDto = {
  id: string; providerId: string; providerName?: string; category: string;
  friendlyName: string; externalServiceId: number; minUnits: number; maxUnits: number;
  supportsCustomLines: boolean; supportsRefill: boolean; maxConcurrentOrders: number;
};
export type ProviderDto = {
  id: string; name: string; apiUrl: string; maskedApiKey: string;
  hasApiKey: boolean; serviceCount: number; createdAt: string;
};
export type BatchDto = {
  id: string; sequenceNumber: number; scheduledFor: string; plannedUnits: number;
  externalOrderId: string | null; externalRefillId: string | null; refillStatus: string | null;
  status: string; rawResponse: unknown;
  actualSentAt: string | null; lastError: string | null; customPayloadLines?: string[];
  phase?: number;
};
export type WorkerTickResult = {
  ran: boolean; startedAt: string; durationMs: number;
  polled: number; dispatched: number; errors: string[];
};
export type CampaignDto = {
  id: string; name: string; targetUrl: string; serviceId: string; service: ServiceDto;
  totalUnits: number; completedUnits: number; durationValue: number;
  durationUnit: string; curveType: "linear" | "front_loaded"; jitterPercent: number;
  customLineCount: number; status: string; createdAt: string; updatedAt: string;
  batches?: BatchDto[];
};
export type PreviewDto = {
  token: string; batches: BatchDto[];
  summary: { batchCount: number; totalUnits: number; startsAt: string; endsAt: string;
    minBatchUnits: number; maxBatchUnits: number };
  service: { id: string; friendlyName: string; providerName: string };
};
export type CategoryLabels = Record<string, string>;
