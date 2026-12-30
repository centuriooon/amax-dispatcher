import { NextRequest, NextResponse } from "next/server";
import { protectedRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { serviceDto } from "@/lib/serializers";
import { serviceSchema } from "@/lib/validation";

export const GET = protectedRoute(async () => {
  const services = await prisma.service.findMany({
    include: { provider: true }, orderBy: [{ category: "asc" }, { friendlyName: "asc" }],
  });
  return NextResponse.json({ services: services.map(serviceDto) });
});

export const POST = protectedRoute(async (request: NextRequest) => {
  const input = serviceSchema.parse(await request.json());
  const service = await prisma.service.create({ data: input, include: { provider: true } });
  return NextResponse.json({ service: serviceDto(service) }, { status: 201 });
});
