import { z } from "zod";

/** Channel names a rule can notify through. */
export const channelEnum = z.enum(["TELEGRAM", "DISCORD", "EMAIL", "MOCK"]);
export type Channel = z.infer<typeof channelEnum>;

export const alertRuleTypeEnum = z.enum([
  "PRICE_BELOW",
  "PRICE_ABOVE",
  "PRICE_DROP_PERCENT",
  "IN_STOCK",
  "OUT_OF_STOCK",
  "CONTENT_CHANGED",
  "HTTP_ERROR",
]);
export type AlertRuleType = z.infer<typeof alertRuleTypeEnum>;

export const monitorTypeEnum = z.enum(["PRICE", "STOCK", "CONTENT"]);
export type MonitorType = z.infer<typeof monitorTypeEnum>;

/** Interval choices offered in the UI (minutes). */
export const INTERVAL_CHOICES = [5, 15, 60, 1440] as const;

/** One alert rule per monitor, created together with it. */
export const alertRuleSchema = z
  .object({
    type: alertRuleTypeEnum,
    threshold: z.coerce.number().optional(),
    dropPercent: z.coerce.number().min(0).max(100).optional(),
    stockKeyword: z.string().max(120).optional(),
    cooldownMinutes: z.coerce.number().int().min(0).max(10080).default(60),
    channels: z.array(channelEnum).min(1).default(["MOCK"]),
  })
  .superRefine((rule, ctx) => {
    const needsThreshold: AlertRuleType[] = ["PRICE_BELOW", "PRICE_ABOVE"];
    if (needsThreshold.includes(rule.type) && (rule.threshold === undefined || Number.isNaN(rule.threshold))) {
      ctx.addIssue({ code: "custom", message: `Rule ${rule.type} requires a numeric threshold` });
    }
    if (rule.type === "PRICE_DROP_PERCENT" && (rule.dropPercent === undefined || rule.dropPercent <= 0)) {
      ctx.addIssue({ code: "custom", message: "PRICE_DROP_PERCENT requires dropPercent > 0" });
    }
    if ((rule.type === "IN_STOCK" || rule.type === "OUT_OF_STOCK") && !rule.stockKeyword) {
      ctx.addIssue({ code: "custom", message: `${rule.type} requires a stockKeyword` });
    }
  });

export type AlertRuleInput = z.infer<typeof alertRuleSchema>;

const createMonitorBase = z.object({
  name: z.string().min(1).max(120),
  url: z.string().url().max(2048),
  type: monitorTypeEnum,
  selector: z.string().max(500).optional(),
  intervalMin: z.coerce
    .number()
    .int()
    .refine((v) => (INTERVAL_CHOICES as readonly number[]).includes(v), {
      message: `intervalMin must be one of ${INTERVAL_CHOICES.join(", ")}`,
    })
    .default(15),
  rule: alertRuleSchema.optional(),
});

/** PRICE monitors need a selector (CSS or JSON path) to locate the value. */
export const createMonitorSchema = createMonitorBase.superRefine((m, ctx) => {
  if (m.type === "PRICE" && (!m.selector || m.selector.trim() === "")) {
    ctx.addIssue({ code: "custom", message: "PRICE monitors require a CSS selector or JSON path" });
  }
});

export type CreateMonitorInput = z.infer<typeof createMonitorSchema>;

export const updateMonitorSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  url: z.string().url().max(2048).optional(),
  type: monitorTypeEnum.optional(),
  selector: z.string().max(500).nullable().optional(),
  intervalMin: z.coerce.number().int().optional(),
  isPaused: z.boolean().optional(),
  rule: alertRuleSchema.optional(),
});

export type UpdateMonitorInput = z.infer<typeof updateMonitorSchema>;

/** Payload for the live "Probar extracción" button. */
export const testExtractSchema = z.object({
  url: z.string().url(),
  type: monitorTypeEnum,
  selector: z.string().max(500).optional(),
});
export type TestExtractInput = z.infer<typeof testExtractSchema>;

/** Webhook / channel configuration stored in WebhookTarget.config (JSON). */
export const telegramConfigSchema = z.object({
  botToken: z.string().min(1),
  chatId: z.string().min(1),
});
export const discordConfigSchema = z.object({ webhookUrl: z.string().url() });
export const emailConfigSchema = z.object({
  host: z.string().min(1),
  port: z.coerce.number().int().default(587),
  user: z.string().optional().default(""),
  pass: z.string().optional().default(""),
  from: z.string().min(3),
  to: z.string().min(3),
});

export const cronRunSchema = z.object({
  secret: z.string().optional(), // also accepted via x-cron-secret header
  monitorId: z.string().optional(), // run a single monitor only
});
