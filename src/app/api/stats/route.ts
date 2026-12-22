import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/** GET /api/stats — KPI cards for the overview. */
export async function GET(): Promise<NextResponse> {
  const since24h = new Date(Date.now() - 86_400_000);

  const [activeMonitors, pausedMonitors, checks24h, failed24h, alertsTotal, latency] = await Promise.all([
    prisma.monitor.count({ where: { isPaused: false } }),
    prisma.monitor.count({ where: { isPaused: true } }),
    prisma.checkResult.count({ where: { createdAt: { gte: since24h } } }),
    prisma.checkResult.count({ where: { createdAt: { gte: since24h }, state: "FAILED" } }),
    prisma.alertEvent.count(),
    prisma.checkResult.aggregate({ where: { createdAt: { gte: since24h }, state: "SUCCESS" }, _avg: { responseTimeMs: true } }),
  ]);

  const uptimePct = checks24h > 0 ? ((checks24h - failed24h) / checks24h) * 100 : 100;
  return NextResponse.json({
    activeMonitors,
    pausedMonitors,
    checks24h,
    failed24h,
    alertsTotal,
    uptimePct: Math.round(uptimePct * 10) / 10,
    avgLatencyMs: Math.round(latency._avg.responseTimeMs ?? 0),
  });
}
