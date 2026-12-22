import { getEnv } from "@/lib/env";
import type { Notifier, NotifyResult } from "./index";

export function telegramNotifier(config?: { botToken: string; chatId: string }): Notifier {
  const env = getEnv();
  const botToken = config?.botToken || env.TELEGRAM_BOT_TOKEN;
  const chatId = config?.chatId || env.TELEGRAM_CHAT_ID;
  return {
    channel: "TELEGRAM",
    isConfigured() {
      return Boolean(botToken && chatId);
    },
    async send(message: string): Promise<NotifyResult> {
      if (!botToken || !chatId) {
        return { state: "SIMULATED", recipient: chatId || "unset", payload: message };
      }
      try {
        const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: message }),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          const body = await res.text().catch(() => "");
          return { state: "FAILED", recipient: chatId, error: `Telegram HTTP ${res.status}: ${body.slice(0, 200)}`, payload: message };
        }
        return { state: "SENT", recipient: chatId, payload: message };
      } catch (err) {
        return { state: "FAILED", recipient: chatId, error: (err as Error).message, payload: message };
      }
    },
  };
}
