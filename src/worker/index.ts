import { getEnv } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { runDueChecks } from "@/services/scheduler/runner";
import { seedIfEmpty } from "@/services/scheduler/seedCheck";

/**
 * Dedicated worker entrypoint (`npm run worker`).
 * Runs an independent Node process — used in production / Docker, so the
 * Next.js server stays free of background CPU work.
 */

const TICK_INTERVAL_MS = 30_000; // poll the DB every 30s for due monitors

async function tick(): Promise<void> {
  const started = Date.now();
  try {
    const results = await runDueChecks();
    if (results.length > 0) {
      const failed = results.filter((r) => r.state === "FAILED").length;
      const alerts = results.filter((r) => r.alertTriggered).length;
      console.log(
        `[worker] tick: ${results.length} checks in ${Date.now() - started}ms — ${results.length - failed} ok, ${failed} failed, ${alerts} alerts`
      );
    }
  } catch (err) {
    console.error("[worker] tick error:", (err as Error).message);
  }
}

async function main(): Promise<void> {
  const env = getEnv();
  console.log(`[worker] PricePulse worker started (concurrency=${env.WORKER_CONCURRENCY}, tick=${TICK_INTERVAL_MS / 1000}s)`);

  if (env.SEED_ON_STARTUP) {
    try {
      await seedIfEmpty();
    } catch (err) {
      console.warn("[worker] seed skipped:", (err as Error).message);
    }
  }

  await tick();
  const timer = setInterval(tick, TICK_INTERVAL_MS);
  timer.unref?.();

  const shutdown = async (sig: string) => {
    console.log(`[worker] ${sig} received, shutting down`);
    clearInterval(timer);
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  // Keep the event loop alive without a busy handle.
  setInterval(() => {}, 1 << 30);
}

void main();
