import { afterEach, describe, expect, it, vi } from "vitest";
import { Provider, Service } from "@prisma/client";
import { checkProviderBalance, checkProviderStatus, createProviderOrder, maskApiKey, ProviderError } from "@/lib/provider";

const provider: Provider = {
  id: "provider-1", name: "MTP", apiUrl: "https://provider.example/api", apiKey: "supersecret1234",
  createdAt: new Date(), updatedAt: new Date(),
};
const service: Service = {
  id: "service-1", providerId: provider.id, category: "Type_1", friendlyName: "Custom text",
  externalServiceId: 456, minUnits: 1, maxUnits: 1000, supportsCustomLines: true,
  createdAt: new Date(), updatedAt: new Date(),
};
function mockResponse(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json" },
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
afterEach(() => vi.unstubAllGlobals());

describe("provider adapter", () => {
  it("masks keys without exposing short credentials", () => {
    expect(maskApiKey(provider.apiKey)).toBe("••••••••1234");
    expect(maskApiKey("abc")).toBe("••••••••");
    expect(maskApiKey("abc")).not.toContain("abc");
  });

  it("creates orders with the exact service payload and custom comments", async () => {
    const fetchMock = mockResponse({ order: 12345 });
    const result = await createProviderOrder(provider, service, {
      targetUrl: "https://example.com/post", plannedUnits: 2, customPayloadLines: ["First", "Second"],
    });
    expect(result.orderId).toBe("12345");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      action: "add", key: provider.apiKey, service: 456, link: "https://example.com/post",
      quantity: 2, comments: "First\nSecond",
    });
  });

  it("maps provider statuses and sends balance requests", async () => {
    let fetchMock = mockResponse({ status: "In progress" });
    expect((await checkProviderStatus(provider, "12345")).status).toBe("In progress");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ action: "status", key: provider.apiKey, order: "12345" });
    fetchMock = mockResponse({ balance: "42.50", currency: "USD" });
    expect(await checkProviderBalance(provider)).toEqual({ balance: "42.50", currency: "USD" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ action: "balance", key: provider.apiKey });
  });

  it("redacts credentials from provider responses", async () => {
    mockResponse({ order: 9, message: "key supersecret1234", key: provider.apiKey });
    const result = await createProviderOrder(provider, service, {
      targetUrl: "https://example.com", plannedUnits: 1, customPayloadLines: ["Hello"],
    });
    expect(JSON.stringify(result.rawResponse)).not.toContain(provider.apiKey);
  });

  it("marks network failures as ambiguous to prevent blind retries", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(createProviderOrder(provider, service, {
      targetUrl: "https://example.com", plannedUnits: 1, customPayloadLines: ["Hello"],
    })).rejects.toMatchObject({ ambiguous: true } satisfies Partial<ProviderError>);
  });
});
