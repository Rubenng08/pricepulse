import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { updateMonitorSchema } from "@/schemas/monitor";

/** GET /api/monitors/[id] — full detail incl. recent check results + alerts. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  const monitor = await prisma.monitor.findUnique({
    where: { id },
    include: {
      alertRule: true,
      checkResults: { orderBy: { createdAt: "desc" }, take: 500 },
      alertEvents: { orderBy: { createdAt: "desc" }, take: 50, include: { notifications: true } },
    },
  });
  if (!monitor) return NextResponse.json({ error: "Monitor not found" }, { status: 404 });
  return NextResponse.json({ monitor });
}

/** PATCH /api/monitors/[id] — edit or pause/resume. */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  const json = await req.json().catch(() => null);
  const parsed = updateMonitorSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 422 });
  }
  const data = parsed.data;
  const exists = await prisma.monitor.findUnique({ where: { id } });
  if (!exists) return NextResponse.json({ error: "Monitor not found" }, { status: 404 });

  const { rule, ...rest } = data;
  const monitor = await prisma.monitor.update({
    where: { id },
    data: {
      ...rest,
      ...(rest.intervalMin !== undefined ? { intervalMin: rest.intervalMin } : {}),
      alertRule: rule
        ? {
            upsert: {
              create: {
                type: rule.type,
                threshold: rule.threshold ?? null,
                dropPercent: rule.dropPercent ?? null,
                stockKeyword: rule.stockKeyword ?? null,
                cooldownMinutes: rule.cooldownMinutes,
                channels: JSON.stringify(rule.channels),
              },
              update: {
                type: rule.type,
                threshold: rule.threshold ?? null,
                dropPercent: rule.dropPercent ?? null,
                stockKeyword: rule.stockKeyword ?? null,
                cooldownMinutes: rule.cooldownMinutes,
                channels: JSON.stringify(rule.channels),
              },
            },
          }
        : undefined,
    },
    include: { alertRule: true },
  });
  return NextResponse.json({ monitor });
}

/** DELETE /api/monitors/[id]. */
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  const exists = await prisma.monitor.findUnique({ where: { id } });
  if (!exists) return NextResponse.json({ error: "Monitor not found" }, { status: 404 });
  await prisma.monitor.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
