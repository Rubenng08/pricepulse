import { z } from "zod";

/**
 * Environment variables validated with Zod at startup.
 * Everything external (Telegram/Discord/SMTP) is optional: when absent the
 * notification adapters fall back to deterministic SIMULATED mode.
 */
const boolish = z
  .string()
  .optional()
  .transform((v) => v === "true" || v === "1");

const envSchema = z.object({
  DATABASE_URL: z.string().default("file:./prisma/dev.db"),
  CRON_SECRET: z.string().min(1).default("dev-cron-secret"),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(3),
  CHECK_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
  CHECK_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  CHECK_MAX_BODY_BYTES: z.coerce.number().int().default(2097152),
  USER_AGENT: z.string().default("PricePulse/1.0 (+https://github.com/Rubenng08/pricepulse)"),
  ALLOW_INTERNAL_TARGETS: boolish,
  TELEGRAM_BOT_TOKEN: z.string().optional().default(""),
  TELEGRAM_CHAT_ID: z.string().optional().default(""),
  DISCORD_WEBHOOK_URL: z.string().optional().default(""),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  EMAIL_FROM: z.string().default("PricePulse <alerts@pricepulse.local>"),
  EMAIL_TO: z.string().optional().default(""),
  SEED_ON_STARTUP: boolish,
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (!cached) cached = envSchema.parse(process.env);
  return cached;
}
