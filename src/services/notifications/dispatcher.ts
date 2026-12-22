import { prisma } from "@/lib/prisma";
import { telegramNotifier } from "./telegram";
import { discordNotifier } from "./discord";
import { emailNotifier } from "./email";
import { mockNotifier } from "./mock";
import type { Notifier, NotifyResult } from "./index";
import type { Channel } from "@/schemas/monitor";

/** Typed channel configuration records (stored as JSON in WebhookTarget.config). */

function readString(cfg: Record<string, unknown> | null, key: string, fallback = ""): string {
  const v = cfg?.[key];
  return typeof v === "string" ? v : fallback;
}

function readNumber(cfg: Record<string, unknown> | null, key: string, fallback: number): number {
  const v = cfg?.[key];
  return typeof v === "number" ? v : fallback;
}

/** Resolve the notifier adapter for a channel (config from DB wins over env). */
export async function resolveNotifier(channel: Channel): Promise<Notifier> {
  switch (channel) {
    case "TELEGRAM": {
      const cfg = await readChannelConfig("TELEGRAM");
      return telegramNotifier({
        botToken: readString(cfg, "botToken"),
        chatId: readString(cfg, "chatId"),
      });
    }
    case "DISCORD": {
      const cfg = await readChannelConfig("DISCORD");
      return discordNotifier({ webhookUrl: readString(cfg, "webhookUrl") });
    }
    case "EMAIL": {
      const cfg = await readChannelConfig("EMAIL");
      return emailNotifier({
        host: readString(cfg, "host"),
        port: readNumber(cfg, "port", 587),
        user: readString(cfg, "user"),
        pass: readString(cfg, "pass"),
        from: readString(cfg, "from"),
        to: readString(cfg, "to"),
      });
    }
    case "MOCK":
    default:
      return mockNotifier();
  }
}

async function readChannelConfig(channel: string): Promise<Record<string, unknown> | null> {
  const target = await prisma.webhookTarget.findFirst({ where: { channel: channel as never, enabled: true } });
  if (!target) return null;
  try {
    return JSON.parse(target.config) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Send one alert message through each requested channel and persist logs. */
export async function dispatchNotification(args: {
  alertEventId: string | null;
  channels: Channel[];
  message: string;
}): Promise<NotifyResult[]> {
  const results: NotifyResult[] = [];
  for (const channel of args.channels) {
    const notifier = await resolveNotifier(channel);
    let result: NotifyResult;
    try {
      result = await notifier.send(args.message);
    } catch (err) {
      result = { state: "FAILED", error: (err as Error).message, payload: args.message };
    }
    await prisma.notificationLog.create({
      data: {
        alertEventId: args.alertEventId,
        channel,
        state: result.state,
        recipient: result.recipient ?? null,
        payload: result.payload,
        error: result.error ?? null,
      },
    });
    console.log(`[notify] ${channel} -> ${result.state}${result.error ? ` (${result.error})` : ""}`);
    results.push(result);
  }
  return results;
}

/** Standalone "Probar alerta" (test a channel without a real alert event). */
export async function sendTestNotification(channel: Channel): Promise<NotifyResult> {
  const message = `🧪 PricePulse test alert — ${new Date().toISOString()}\nIf you read this, the ${channel} channel works.`;
  const results = await dispatchNotification({ alertEventId: null, channels: [channel], message });
  return results[0];
}
