import { BatchStatus, Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { ApiError, protectedRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { checkRefillStatus, createRefill, ProviderError } from "@/lib/provider";
import { batchDto } from "@/lib/serializers";

type Context = { params: Promise<{ id: string }> };

function json(value: unknown): Prisma.InputJsonValue {
  try {
    return JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
  } catch {
    return { error: "Provider response could not be serialized" };
  }
}

/**
 * Triggers a provider refill (`action=refill`) for a completed batch, or refreshes the
 * status of an existing refill (`action=refill_status`), then persists both fields.
 */
export const POST = protectedRoute(async (_request: NextRequest, context: Context) => {
  const { id } = await context.params;
  const batch = await prisma.scheduledBatch.findUnique({
    where: { id },
    include: { campaign: { include: { service: { include: { provider: true } } } } },
  });
  if (!batch) throw new ApiError("Batch not found.", 404);
  if (!batch.externalOrderId) throw new ApiError("This batch has no provider order to refill.", 409);
  if (batch.status !== BatchStatus.completed) throw new ApiError("Only completed batches can be refilled.", 409);

  const provider = batch.campaign.service.provider;
  let externalRefillId = batch.externalRefillId;
  let refillStatus = batch.refillStatus ?? "Requested";
  let rawResponse: unknown = batch.rawResponse;
  let warning = "";

  if (!externalRefillId) {
    try {
      const created = await createRefill(provider.apiUrl, provider.apiKey, batch.externalOrderId);
      externalRefillId = created.refillId;
      refillStatus = "Requested";
      rawResponse = created.rawResponse;
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      await prisma.scheduledBatch.update({
        where: { id: batch.id },
        data: { lastError: `Refill failed: ${error.message}`, rawResponse: json(error.rawResponse) },
      });
      throw new ApiError(`Refill failed: ${error.message}`, 502);
    }
  }

  try {
    const status = await checkRefillStatus(provider.apiUrl, provider.apiKey, externalRefillId);
    refillStatus = status.status;
    rawResponse = status.rawResponse;
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    warning = `Refill #${externalRefillId} was submitted but the status check failed: ${error.message}`;
    if (error.rawResponse) rawResponse = error.rawResponse;
  }

  const updated = await prisma.scheduledBatch.update({
    where: { id: batch.id },
    data: {
      externalRefillId,
      refillStatus,
      rawResponse: json(rawResponse),
      lastError: warning || null,
    },
  });
  return NextResponse.json({ batch: batchDto(updated, true), warning: warning || undefined });
});
