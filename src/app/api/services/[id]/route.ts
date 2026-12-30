import { NextRequest, NextResponse } from "next/server";
import { ApiError, protectedRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { serviceDto } from "@/lib/serializers";
import { serviceSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const PATCH = protectedRoute(async (request: NextRequest, context: Context) => {
  const { id } = await context.params;
  const input = serviceSchema.parse(await request.json());
  const service = await prisma.service.update({ where: { id }, data: input, include: { provider: true } });
  return NextResponse.json({ service: serviceDto(service) });
});

export const DELETE = protectedRoute(async (_request: NextRequest, context: Context) => {
  const { id } = await context.params;
  const campaigns = await prisma.campaign.count({ where: { serviceId: id } });
  if (campaigns) throw new ApiError("This service is used by campaigns and cannot be deleted.", 409);
  await prisma.service.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
