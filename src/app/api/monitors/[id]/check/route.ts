import { NextRequest, NextResponse } from "next/server";
import { runMonitorNow } from "@/services/scheduler/runner";

/** POST /api/monitors/[id]/check — "Comprobar ahora": immediate real check. */
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  const outcome = await runMonitorNow(id);
  if (outcome.skipped) return NextResponse.json({ outcome }, { status: 409 });
  return NextResponse.json({ outcome });
}
