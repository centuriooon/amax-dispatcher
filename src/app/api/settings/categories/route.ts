import { NextRequest, NextResponse } from "next/server";
import { protectedRoute } from "@/lib/api";
import { CATEGORIES, DEFAULT_CATEGORY_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { categorySettingsSchema } from "@/lib/validation";

export const GET = protectedRoute(async () => {
  const rows = await prisma.categorySetting.findMany();
  const labels = { ...DEFAULT_CATEGORY_LABELS };
  for (const row of rows) labels[row.category] = row.displayName;
  return NextResponse.json({ labels });
});

export const PUT = protectedRoute(async (request: NextRequest) => {
  const { labels } = categorySettingsSchema.parse(await request.json());
  await prisma.$transaction(CATEGORIES.map((category) => prisma.categorySetting.upsert({
    where: { category }, create: { category, displayName: labels[category] ?? DEFAULT_CATEGORY_LABELS[category] },
    update: { displayName: labels[category] ?? DEFAULT_CATEGORY_LABELS[category] },
  })));
  return NextResponse.json({ labels });
});
