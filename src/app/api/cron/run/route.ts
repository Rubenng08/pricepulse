import { NextRequest, NextResponse } from "next/server";
import { cronRunSchema } from "@/schemas/monitor";
import { runDueChecks, runMonitorNow } from "@/services/scheduler/runner";
import { getEnv } from "@/lib/env";

/**
 * POST /api/cron/run — secure scheduler entrypoint for external cron
 * (Vercel Cron, GitHub Actions, system crontab). Protected by CRON_SECRET
 * via `x-cron-secret` header or body.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const env = getEnv();
  const headerSecret = req.headers.get("x-cron-secret");
  const json = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = cronRunSchema.safeParse(json);

  const secret = headerSecret ?? (parsed.success ? parsed.data.secret : undefined);
  if (!secret || secret !== env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const monitorId = parsed.success && parsed.data.monitorId ? parsed.data.monitorId : undefined;
  const results = monitorId ? [await runMonitorNow(monitorId)] : await runDueChecks();
  return NextResponse.json({ ran: results.length, results });
}
