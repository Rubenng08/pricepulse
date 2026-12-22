import { getEnv } from "@/lib/env";
import type { Notifier, NotifyResult } from "./index";

export function discordNotifier(config?: { webhookUrl: string }): Notifier {
  const env = getEnv();
  const webhookUrl = config?.webhookUrl || env.DISCORD_WEBHOOK_URL;
  return {
    channel: "DISCORD",
    isConfigured() {
      return Boolean(webhookUrl);
    },
    async send(message: string): Promise<NotifyResult> {
      if (!webhookUrl) {
        return { state: "SIMULATED", recipient: "unset", payload: message };
      }
      try {
        const res = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: "PricePulse",
            embeds: [
              {
                title: "⚡ PricePulse Alert",
                description: message,
                color: 0x6366f1,
                timestamp: new Date().toISOString(),
              },
            ],
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          const body = await res.text().catch(() => "");
          return { state: "FAILED", recipient: "discord-webhook", error: `Discord HTTP ${res.status}: ${body.slice(0, 200)}`, payload: message };
        }
        return { state: "SENT", recipient: "discord-webhook", payload: message };
      } catch (err) {
        return { state: "FAILED", recipient: "discord-webhook", error: (err as Error).message, payload: message };
      }
    },
  };
}
