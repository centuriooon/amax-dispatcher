import { Provider, Service } from "@prisma/client";

export type ProviderPayload = Record<string, string | number>;
export type ProviderStatus = "Completed" | "In progress" | "Pending" | "Partial" | "Canceled";

export class ProviderError extends Error {
  constructor(message: string, public rawResponse: unknown = { error: message }, public ambiguous = false) {
    super(message);
  }
}

export function maskApiKey(key: string) {
  return `••••••••${key.length > 4 ? key.slice(-4) : ""}`;
}

export function providerDto(provider: Provider & { _count?: { services: number } }) {
  return {
    id: provider.id,
    name: provider.name,
    apiUrl: provider.apiUrl,
    maskedApiKey: maskApiKey(provider.apiKey),
    hasApiKey: Boolean(provider.apiKey),
    serviceCount: provider._count?.services ?? 0,
    createdAt: provider.createdAt.toISOString(),
  };
}

function redact(value: unknown, secret: string): unknown {
  if (typeof value === "string") return value.split(secret).join("[redacted]");
  if (Array.isArray(value)) return value.map((item) => redact(item, secret));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) =>
      [key, /^(api_?key|key)$/i.test(key) ? "[redacted]" : redact(item, secret)]));
  }
  return value;
}

function apiError(data: unknown): string | null {
  if (data && typeof data === "object" && "error" in data) {
    const value = (data as { error?: unknown }).error;
    if (value !== undefined && value !== null && String(value).trim()) return String(value);
  }
  return null;
}

/** Adds the HTTP status alongside the provider body so batch logs show exactly what failed. */
function errorPayload(data: unknown, status: number, fallbackMessage: string): unknown {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return { ...(data as Record<string, unknown>), httpStatus: status };
  }
  return { error: fallbackMessage, httpStatus: status, response: data ?? null };
}

/**
 * PerfectPanel `/api/v2` expects standard form-encoded POST parameters
 * (`key`, `action`, `service`, `link`, `quantity`, `comments`, ...).
 */
async function post(apiUrl: string, apiKey: string, payload: ProviderPayload) {
  const body = new URLSearchParams();
  for (const [name, value] of Object.entries({ ...payload, key: apiKey })) {
    body.append(name, String(value));
  }
  let response: Response;
  try {
    response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: body.toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ProviderError("The provider could not be reached or timed out.", { error: "Network timeout or connection failure" }, true);
  }
  const text = await response.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    const message = `Provider returned a non-JSON response (HTTP ${response.status}).`;
    throw new ProviderError(message, redact({
      error: message, httpStatus: response.status, response: text.slice(0, 2000),
    }, apiKey));
  }
  data = redact(data, apiKey);
  const message = apiError(data);
  if (!response.ok) {
    const failure = message ?? `Provider returned HTTP ${response.status}.`;
    throw new ProviderError(failure, errorPayload(data, response.status, failure));
  }
  if (message) throw new ProviderError(message, errorPayload(data, response.status, message));
  return data as Record<string, unknown>;
}

async function request(provider: Provider, payload: ProviderPayload) {
  return post(provider.apiUrl, provider.apiKey, payload);
}

export async function createProviderOrder(provider: Provider, service: Service, input: {
  targetUrl: string;
  plannedUnits: number;
  customPayloadLines: string[];
}) {
  const payload: ProviderPayload = {
    action: "add",
    service: service.externalServiceId,
    link: input.targetUrl,
    quantity: input.plannedUnits,
  };
  if (service.supportsCustomLines) payload.comments = input.customPayloadLines.join("\n");
  const data = await request(provider, payload);
  if (!("order" in data) || !["string", "number"].includes(typeof data.order)) {
    throw new ProviderError("Provider response did not include a valid order ID.", data, true);
  }
  return { orderId: String(data.order), rawResponse: data };
}

export async function checkProviderStatus(provider: Provider, externalOrderId: string) {
  const data = await request(provider, { action: "status", order: externalOrderId });
  if (!("status" in data)) {
    throw new ProviderError("Provider response did not include an order status.", data);
  }
  const status = String(data.status).toLowerCase();
  const statuses: Record<string, ProviderStatus> = {
    completed: "Completed", "in progress": "In progress", processing: "In progress",
    in_progress: "In progress", "in-progress": "In progress", pending: "Pending",
    partial: "Partial", canceled: "Canceled", cancelled: "Canceled",
  };
  if (!statuses[status]) throw new ProviderError(`Unknown provider status: ${String(data.status)}`, data);
  return { status: statuses[status], rawResponse: data };
}

export async function checkProviderBalance(provider: Provider) {
  return request(provider, { action: "balance" });
}

/** Requests a refill for a completed order (`action=refill` returns `{ "refill": 12345 }`). */
export async function createRefill(apiUrl: string, apiKey: string, externalOrderId: string) {
  const data = await post(apiUrl, apiKey, { action: "refill", order: externalOrderId });
  if (!("refill" in data) || !["string", "number"].includes(typeof data.refill)) {
    throw new ProviderError("Provider response did not include a valid refill ID.", data, true);
  }
  return { refillId: String(data.refill), rawResponse: data };
}

/** Polls an existing refill (`action=refill_status`). */
export async function checkRefillStatus(apiUrl: string, apiKey: string, refillId: string) {
  const data = await post(apiUrl, apiKey, { action: "refill_status", refill: refillId });
  const status = typeof data.status === "string" && data.status.trim() ? data.status.trim() : null;
  if (status) return { status, rawResponse: data };
  // Some panels only echo the refill ID while the refill is still queued.
  if ("refill" in data) return { status: "Pending", rawResponse: data };
  throw new ProviderError("Provider response did not include a refill status.", data);
}
