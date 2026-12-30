import { afterEach, describe, expect, it, vi } from "vitest";
import { Provider, Service } from "@prisma/client";
import { checkProviderBalance, checkProviderStatus, checkRefillStatus, createProviderOrder, createRefill, maskApiKey, ProviderError } from "@/lib/provider";

const provider: Provider = {
  id: "provider-1", name: "MTP", apiUrl: "https://provider.example/api", apiKey: "supersecret1234",
  createdAt: new Date(), updatedAt: new Date(),
};
const service: Service = {
  id: "service-1", providerId: provider.id, category: "Type_1", friendlyName: "Custom text",
  externalServiceId: 456, minUnits: 1, maxUnits: 1000, supportsCustomLines: true, supportsRefill: true,
  maxConcurrentOrders: 1, createdAt: new Date(), updatedAt: new Date(),
};
function mockResponse(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json" },
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
function formBody(fetchMock: ReturnType<typeof vi.fn>) {
  return Object.fromEntries(new URLSearchParams(fetchMock.mock.calls[0][1].body as string));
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
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      "Content-Type": "application/x-www-form-urlencoded",
    });
    expect(formBody(fetchMock)).toEqual({
      action: "add", key: provider.apiKey, service: "456", link: "https://example.com/post",
      quantity: "2", comments: "First\nSecond",
    });
  });

  it("maps provider statuses and sends balance requests", async () => {
    let fetchMock = mockResponse({ status: "In progress" });
    expect((await checkProviderStatus(provider, "12345")).status).toBe("In progress");
    expect(formBody(fetchMock)).toEqual({ action: "status", key: provider.apiKey, order: "12345" });
    fetchMock = mockResponse({ balance: "42.50", currency: "USD" });
    expect(await checkProviderBalance(provider)).toEqual({ balance: "42.50", currency: "USD" });
    expect(formBody(fetchMock)).toEqual({ action: "balance", key: provider.apiKey });
  });

  it("treats Processing and its variants as In progress", async () => {
    for (const status of ["Processing", "processing", "In_Progress", "in-progress"]) {
      mockResponse({ status });
      const result = await checkProviderStatus(provider, "12345");
      expect(result.status).toBe("In progress");
      expect(result.rawResponse).toEqual({ status });
    }
  });

  it("creates refills and polls refill status with form-encoded payloads", async () => {
    let fetchMock = mockResponse({ refill: 12345 });
    const created = await createRefill(provider.apiUrl, provider.apiKey, "98765");
    expect(created.refillId).toBe("12345");
    expect(created.rawResponse).toEqual({ refill: 12345 });
    expect(formBody(fetchMock)).toEqual({ action: "refill", key: provider.apiKey, order: "98765" });

    fetchMock = mockResponse({ refill: 12345, status: "Completed" });
    const status = await checkRefillStatus(provider.apiUrl, provider.apiKey, "12345");
    expect(status.status).toBe("Completed");
    expect(formBody(fetchMock)).toEqual({ action: "refill_status", key: provider.apiKey, refill: "12345" });
  });

  it("treats a refill response without a status as pending", async () => {
    mockResponse({ refill: 12345 });
    const status = await checkRefillStatus(provider.apiUrl, provider.apiKey, "12345");
    expect(status.status).toBe("Pending");
  });

  it("surfaces HTTP and API errors with the status attached", async () => {
    mockResponse({ error: "Incorrect order ID" }, 422);
    await expect(createRefill(provider.apiUrl, provider.apiKey, "bad")).rejects.toMatchObject({
      message: "Incorrect order ID",
      rawResponse: { error: "Incorrect order ID", httpStatus: 422 },
    } satisfies Partial<ProviderError>);

    mockResponse({ error: "Not enough funds" });
    await expect(createProviderOrder(provider, service, {
      targetUrl: "https://example.com", plannedUnits: 1, customPayloadLines: ["Hello"],
    })).rejects.toMatchObject({
      message: "Not enough funds",
      rawResponse: { error: "Not enough funds", httpStatus: 200 },
    } satisfies Partial<ProviderError>);

    const fetchMock = vi.fn().mockResolvedValue(new Response("<html>Bad Gateway</html>", {
      status: 502, headers: { "Content-Type": "text/html" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(checkProviderStatus(provider, "12345")).rejects.toMatchObject({
      message: "Provider returned a non-JSON response (HTTP 502).",
      rawResponse: { error: "Provider returned a non-JSON response (HTTP 502).", httpStatus: 502 },
    } satisfies Partial<ProviderError>);
  });

  it("redacts credentials from provider responses", async () => {
    mockResponse({ order: 9, message: "key supersecret1234", key: provider.apiKey });
    const result = await createProviderOrder(provider, service, {
      targetUrl: "https://example.com", plannedUnits: 1, customPayloadLines: ["Hello"],
    });
    expect(JSON.stringify(result.rawResponse)).not.toContain(provider.apiKey);
  });

  it("rejects refill responses without a refill ID", async () => {
    mockResponse({ order: 1 });
    await expect(createRefill(provider.apiUrl, provider.apiKey, "98765")).rejects.toMatchObject({
      message: "Provider response did not include a valid refill ID.",
    } satisfies Partial<ProviderError>);
  });

  it("marks network failures as ambiguous to prevent blind retries", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(createProviderOrder(provider, service, {
      targetUrl: "https://example.com", plannedUnits: 1, customPayloadLines: ["Hello"],
    })).rejects.toMatchObject({ ambiguous: true } satisfies Partial<ProviderError>);
  });
});
