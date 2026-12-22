import { NextRequest, NextResponse } from "next/server";
import { channelEnum } from "@/schemas/monitor";
import { sendTestNotification } from "@/services/notifications/dispatcher";

/** POST /api/settings/channels/test — "Probar alerta" button. */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const body = (await req.json().catch(() => null)) as { channel?: string } | null;
  const parsed = channelEnum.safeParse(body?.channel);
  if (!parsed.success) return NextResponse.json({ error: "Invalid channel" }, { status: 422 });
  const result = await sendTestNotification(parsed.data);
  return NextResponse.json({ result });
}
