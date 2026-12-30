import { NextRequest, NextResponse } from "next/server";
import { ApiError, errorResponse, protectedRoute } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { checkProviderBalance, ProviderError } from "@/lib/provider";

type Context = { params: Promise<{ id: string }> };

export const POST = protectedRoute(async (_request: NextRequest, context: Context) => {
  const { id } = await context.params;
  const provider = await prisma.provider.findUnique({ where: { id } });
  if (!provider) throw new ApiError("Provider not found.", 404);
  try {
    const balance = await checkProviderBalance(provider);
    return NextResponse.json({ balance });
  } catch (error) {
    if (error instanceof ProviderError) return NextResponse.json({ error: error.message }, { status: 502 });
    return errorResponse(error);
  }
});
