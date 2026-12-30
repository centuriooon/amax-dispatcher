import { NextRequest, NextResponse } from "next/server";
import { ApiError, protectedRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { providerDto } from "@/lib/provider";
import { providerUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const PATCH = protectedRoute(async (request: NextRequest, context: Context) => {
  const { id } = await context.params;
  const input = providerUpdateSchema.parse(await request.json());
  const current = await prisma.provider.findUnique({ where: { id } });
  if (!current) throw new ApiError("Provider not found.", 404);
  const provider = await prisma.provider.update({
    where: { id },
    data: { name: input.name, apiUrl: input.apiUrl, apiKey: input.apiKey || current.apiKey },
    include: { _count: { select: { services: true } } },
  });
  return NextResponse.json({ provider: providerDto(provider) });
});

export const DELETE = protectedRoute(async (_request: NextRequest, context: Context) => {
  const { id } = await context.params;
  const count = await prisma.service.count({ where: { providerId: id } });
  if (count) throw new ApiError("Remove this provider's services before deleting it.", 409);
  await prisma.provider.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
