import type { AlertEvent, Monitor } from "@prisma/client";

/**
 * Notification adapters — each channel implements the same interface so the
 * dispatcher stays channel-agnostic. Missing credentials => SIMULATED mode:
 * the message is returned and logged as NotificationLog(state=SIMULATED).
 */

export type NotifyResult = {
  state: "SENT" | "SIMULATED" | "FAILED";
  recipient?: string;
  error?: string;
  payload: string;
};

export type Notifier = {
  channel: "TELEGRAM" | "DISCORD" | "EMAIL" | "MOCK";
  isConfigured(): boolean;
  send(message: string): Promise<NotifyResult>;
};

/** Shared payload renderer (title, old vs new price, % delta, link). */
export function renderAlertMessage(args: {
  monitor: Pick<Monitor, "name" | "url">;
  event: Pick<AlertEvent, "ruleType" | "message" | "oldValue" | "newValue" | "changePct">;
}): string {
  const lines: string[] = [];
  lines.push(`⚡ PricePulse Alert — ${args.monitor.name}`);
  lines.push(`Rule: ${args.event.ruleType}`);
  lines.push(args.event.message);
  if (args.event.oldValue != null && args.event.newValue != null) {
    const pct = args.event.changePct ?? (((args.event.newValue - args.event.oldValue) / args.event.oldValue) * 100);
    lines.push(`Price: ${args.event.oldValue} → ${args.event.newValue} (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%)`);
  }
  lines.push(args.monitor.url);
  return lines.join("\n");
}

export { telegramNotifier } from "./telegram";
export { discordNotifier } from "./discord";
export { emailNotifier } from "./email";
export { mockNotifier } from "./mock";
