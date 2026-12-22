import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/** GET /api/alerts — global alert events + notification logs with filters. */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);
  const channel = searchParams.get("channel");
  const state = searchParams.get("state");

  const events = await prisma.alertEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      monitor: { select: { id: true, name: true, type: true } },
      notifications: {
        ...(channel || state ? { where: { ...(channel ? { channel: channel as never } : {}), ...(state ? { state: state as never } : {}) } } : {}),
        orderBy: { createdAt: "desc" },
      },
    },
  });
  return NextResponse.json({ events });
}
