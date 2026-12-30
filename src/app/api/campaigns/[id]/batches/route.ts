import { NextRequest, NextResponse } from "next/server";
import { protectedRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { batchDto } from "@/lib/serializers";

type Context = { params: Promise<{ id: string }> };

export const GET = protectedRoute(async (request: NextRequest, context: Context) => {
  const { id } = await context.params;
  const page = Math.max(1, Number(request.nextUrl.searchParams.get("page")) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(request.nextUrl.searchParams.get("pageSize")) || 50));
  const [batches, total] = await prisma.$transaction([
    prisma.scheduledBatch.findMany({
      where: { campaignId: id }, orderBy: { sequenceNumber: "asc" },
      skip: (page - 1) * pageSize, take: pageSize,
    }),
    prisma.scheduledBatch.count({ where: { campaignId: id } }),
  ]);
  return NextResponse.json({ batches: batches.map((batch) => batchDto(batch, true)), total, page, pageSize });
});
