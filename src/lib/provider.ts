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

async function request(provider: Provider, payload: ProviderPayload) {
  let response: Response;
  try {
    response = await fetch(provider.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ ...payload, key: provider.apiKey }),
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
    data = { error: "Provider returned a non-JSON response", response: text.slice(0, 2000) };
  }
  data = redact(data, provider.apiKey);
  if (!response.ok) throw new ProviderError(`Provider returned HTTP ${response.status}.`, data);
  if (typeof data === "object" && data && "error" in data && data.error) {
    throw new ProviderError(String(data.error), data);
  }
  return data;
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
  if (typeof data !== "object" || !data || !("order" in data) ||
      !["string", "number"].includes(typeof data.order)) {
    throw new ProviderError("Provider response did not include a valid order ID.", data, true);
  }
  return { orderId: String(data.order), rawResponse: data };
}

export async function checkProviderStatus(provider: Provider, externalOrderId: string) {
  const data = await request(provider, { action: "status", order: externalOrderId });
  if (typeof data !== "object" || !data || !("status" in data)) {
    throw new ProviderError("Provider response did not include an order status.", data);
  }
  const status = String(data.status).toLowerCase();
  const statuses: Record<string, ProviderStatus> = {
    completed: "Completed", "in progress": "In progress", pending: "Pending",
    partial: "Partial", canceled: "Canceled", cancelled: "Canceled",
  };
  if (!statuses[status]) throw new ProviderError(`Unknown provider status: ${String(data.status)}`, data);
  return { status: statuses[status], rawResponse: data };
}

export async function checkProviderBalance(provider: Provider) {
  return request(provider, { action: "balance" });
}
