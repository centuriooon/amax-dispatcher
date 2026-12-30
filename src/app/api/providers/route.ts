import { NextRequest, NextResponse } from "next/server";
import { protectedRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { providerDto } from "@/lib/provider";
import { providerCreateSchema } from "@/lib/validation";

export const GET = protectedRoute(async () => {
  const providers = await prisma.provider.findMany({
    include: { _count: { select: { services: true } } }, orderBy: { name: "asc" },
  });
  return NextResponse.json({ providers: providers.map(providerDto) });
});

export const POST = protectedRoute(async (request: NextRequest) => {
  const input = providerCreateSchema.parse(await request.json());
  const provider = await prisma.provider.create({ data: input, include: { _count: { select: { services: true } } } });
  return NextResponse.json({ provider: providerDto(provider) }, { status: 201 });
});
