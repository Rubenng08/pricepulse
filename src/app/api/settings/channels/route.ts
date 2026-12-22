import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { channelEnum, telegramConfigSchema, discordConfigSchema, emailConfigSchema } from "@/schemas/monitor";
import { getEnv } from "@/lib/env";

/** GET /api/settings/channels — channel status for the settings page. */
export async function GET(): Promise<NextResponse> {
  const env = getEnv();
  const targets = await prisma.webhookTarget.findMany();
  const byChannel = (ch: string) => targets.find((t) => t.channel === ch);
  return NextResponse.json({
    channels: [
      {
        channel: "TELEGRAM",
        configured: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) || Boolean(byChannel("TELEGRAM")),
        source: env.TELEGRAM_BOT_TOKEN ? "env" : byChannel("TELEGRAM") ? "db" : "none",
      },
      {
        channel: "DISCORD",
        configured: Boolean(env.DISCORD_WEBHOOK_URL) || Boolean(byChannel("DISCORD")),
        source: env.DISCORD_WEBHOOK_URL ? "env" : byChannel("DISCORD") ? "db" : "none",
      },
      {
        channel: "EMAIL",
        configured: Boolean(env.SMTP_HOST && env.EMAIL_TO) || Boolean(byChannel("EMAIL")),
        source: env.SMTP_HOST ? "env" : byChannel("EMAIL") ? "db" : "none",
      },
      { channel: "MOCK", configured: true, source: "always" },
    ],
    targets,
  });
}

/** PUT /api/settings/channels — save channel config (overrides .env). */
export async function PUT(req: NextRequest): Promise<NextResponse> {
  const body = (await req.json().catch(() => null)) as { channel?: string; config?: Record<string, unknown> } | null;
  const channel = body?.channel;
  const parsedChannel = channelEnum.safeParse(channel);
  if (!parsedChannel.success || parsedChannel.data === "MOCK") {
    return NextResponse.json({ error: "Invalid channel" }, { status: 422 });
  }
  const config = body!.config ?? {};
  const schema =
    parsedChannel.data === "TELEGRAM" ? telegramConfigSchema : parsedChannel.data === "DISCORD" ? discordConfigSchema : emailConfigSchema;
  const parsed = schema.safeParse(config);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 422 });
  }

  const existing = await prisma.webhookTarget.findFirst({ where: { channel: parsedChannel.data } });
  const target = existing
    ? await prisma.webhookTarget.update({ where: { id: existing.id }, data: { config: JSON.stringify(parsed.data), enabled: true } })
    : await prisma.webhookTarget.create({
        data: { channel: parsedChannel.data, label: parsedChannel.data, config: JSON.stringify(parsed.data), enabled: true },
      });
  return NextResponse.json({ target });
}
