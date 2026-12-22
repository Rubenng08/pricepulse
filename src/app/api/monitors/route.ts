import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createMonitorSchema } from "@/schemas/monitor";
import { assertSafeUrl } from "@/services/scraper/urlGuard";
import type { Channel } from "@/schemas/monitor";

/** GET /api/monitors — list with latest status, value, sparkline data. */
export async function GET(): Promise<NextResponse> {
  const monitors = await prisma.monitor.findMany({
    include: { alertRule: true, checkResults: { orderBy: { createdAt: "desc" }, take: 40 } },
    orderBy: { createdAt: "desc" },
  });

  const payload = monitors.map((m) => {
    const success = m.checkResults.filter((r) => r.state === "SUCCESS");
    const last = m.checkResults[0];
    const prev = success[1];
    return {
      id: m.id,
      name: m.name,
      url: m.url,
      type: m.type,
      selector: m.selector,
      intervalMin: m.intervalMin,
      isPaused: m.isPaused,
      status: m.status,
      lastValue: m.lastValue,
      lastStockState: m.lastStockState,
      lastHttpCode: last?.httpCode ?? m.lastHttpCode,
      lastCheckedAt: m.lastCheckedAt,
      rule: m.alertRule
        ? { type: m.alertRule.type, threshold: m.alertRule.threshold, dropPercent: m.alertRule.dropPercent, cooldownMinutes: m.alertRule.cooldownMinutes, channels: safeChannels(m.alertRule.channels) }
        : null,
      variationPct:
        m.lastValue != null && prev?.value
          ? ((m.lastValue - prev.value) / prev.value) * 100
          : null,
      sparkline: success
        .slice(0, 30)
        .reverse()
        .map((r) => ({ at: r.createdAt, value: r.value })),
    };
  });
  return NextResponse.json({ monitors: payload });
}

function safeChannels(raw: string): Channel[] {
  try {
    return JSON.parse(raw) as Channel[];
  } catch {
    return [];
  }
}

/** POST /api/monitors — create monitor (+ optional alert rule). */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const json = await req.json().catch(() => null);
  const parsed = createMonitorSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 422 });
  }
  const data = parsed.data;

  // SSRF check at creation time — reject obviously internal targets.
  try {
    assertSafeUrl(data.url);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }

  const monitor = await prisma.monitor.create({
    data: {
      name: data.name,
      url: data.url,
      type: data.type,
      selector: data.selector ?? null,
      intervalMin: data.intervalMin,
      alertRule: data.rule
        ? {
            create: {
              type: data.rule.type,
              threshold: data.rule.threshold ?? null,
              dropPercent: data.rule.dropPercent ?? null,
              stockKeyword: data.rule.stockKeyword ?? null,
              cooldownMinutes: data.rule.cooldownMinutes,
              channels: JSON.stringify(data.rule.channels),
            },
          }
        : undefined,
    },
    include: { alertRule: true },
  });
  return NextResponse.json({ monitor }, { status: 201 });
}
