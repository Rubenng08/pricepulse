import { PrismaClient, type MonitorType, type AlertRuleType } from "@prisma/client";

/**
 * Seed: 5 demo monitors (all pointing at the built-in mock targets) +
 * 30 days of history, alert events and simulated notifications so the
 * dashboard is rich from the very first run.
 */

const prisma = new PrismaClient();

const BASE_URL = process.env.APP_URL ?? "http://localhost:3000";

function pseudo(seed: number): number {
  const x = Math.sin(seed * 99991) * 43758.5453;
  return x - Math.floor(x);
}

type MonitorSeed = {
  name: string;
  url: string;
  type: MonitorType;
  selector?: string | null;
  intervalMin: number;
  rule: { type: AlertRuleType; threshold?: number; dropPercent?: number; stockKeyword?: string; cooldownMinutes: number; channels: string[] };
  history: (i: number, now: Date) => { value?: number; inStock?: boolean; hash?: string; httpCode: number; responseTimeMs: number; error?: string };
  triggerAlerts?: (i: number) => boolean;
};

const gpuSeed: MonitorSeed = {
  name: "GPU RTX 4070 Super — TechMart",
  url: `${BASE_URL}/api/mock-targets/gpu-price`,
  type: "PRICE",
  selector: "#product-price",
  intervalMin: 15,
  rule: { type: "PRICE_BELOW", threshold: 520, cooldownMinutes: 120, channels: ["TELEGRAM", "DISCORD"] },
  history: (i, now) => {
    const base = 599.99;
    const wave = Math.sin((i / 30) * Math.PI * 2 - Math.PI) * 120;
    const jitter = (pseudo(i * 7 + 3) - 0.5) * 24;
    const value = Math.round((base + wave + jitter) * 100) / 100;
    return { value, httpCode: pseudo(i * 13) > 0.97 ? 503 : 200, responseTimeMs: Math.round(180 + pseudo(i) * 420), error: pseudo(i * 13) > 0.97 ? "HTTP 503 (retryable)" : undefined };
  },
  triggerAlerts: (i) => pseudo(i * 31) > 0.93,
};

const gpuDropSeed: MonitorSeed = {
  name: "Monitor 4K — DropHunter",
  url: `${BASE_URL}/api/mock-targets/gpu-price`,
  type: "PRICE",
  selector: ".price",
  intervalMin: 60,
  rule: { type: "PRICE_DROP_PERCENT", dropPercent: 10, cooldownMinutes: 240, channels: ["EMAIL"] },
  history: (i) => {
    const base = 599.99;
    const wave = Math.sin((i / 30) * Math.PI * 2) * 90;
    const value = Math.round((base + wave) * 100) / 100;
    return { value, httpCode: 200, responseTimeMs: Math.round(220 + pseudo(i * 3) * 260) };
  },
};

const ticketsSeed: MonitorSeed = {
  name: "Entradas MAREA — TicketLive",
  url: `${BASE_URL}/api/mock-targets/concert-tickets`,
  type: "STOCK",
  selector: ".ticket-status",
  intervalMin: 5,
  rule: { type: "IN_STOCK", stockKeyword: "Comprar entradas", cooldownMinutes: 30, channels: ["DISCORD", "TELEGRAM"] },
  history: (i) => {
    const inStock = i % 4 !== 3;
    return { inStock, httpCode: 200, responseTimeMs: Math.round(120 + pseudo(i * 5) * 180) };
  },
  triggerAlerts: (i) => i % 4 === 0,
};

const jobsSeed: MonitorSeed = {
  name: "Ofertas empleo Junior — JobsFeed API",
  url: `${BASE_URL}/api/mock-targets/jobs-feed`,
  type: "CONTENT",
  selector: "$.jobs",
  intervalMin: 60,
  rule: { type: "CONTENT_CHANGED", cooldownMinutes: 360, channels: ["EMAIL", "MOCK"] },
  history: (i) => {
    const slot = Math.floor(i / 4);
    const hashInput = JSON.stringify(slot);
    // Stable fake SHA-256-like hash per slot
    let h = 0;
    for (const c of hashInput) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return { hash: h.toString(16).padStart(8, "0").repeat(8), httpCode: 200, responseTimeMs: Math.round(90 + pseudo(i * 11) * 140) };
  },
  triggerAlerts: (i) => i % 4 === 0,
};

const apiHealthSeed: MonitorSeed = {
  name: "API pública de pagos — Healthcheck",
  url: `${BASE_URL}/api/mock-targets/jobs-feed`,
  type: "CONTENT",
  selector: "$.status",
  intervalMin: 15,
  rule: { type: "HTTP_ERROR", cooldownMinutes: 60, channels: ["TELEGRAM"] },
  history: (i) => {
    const degraded = pseudo(i * 17) > 0.94;
    return {
      hash: degraded ? "degraded" : "ok-stable",
      httpCode: degraded ? 503 : 200,
      responseTimeMs: Math.round(60 + pseudo(i * 2) * 130),
      error: degraded ? "HTTP 503" : undefined,
    };
  },
  triggerAlerts: (i) => pseudo(i * 17) > 0.94,
};

const SEEDS = [gpuSeed, ticketsSeed, jobsSeed, apiHealthSeed, gpuDropSeed];

export async function seed(): Promise<{ monitors: number; checks: number; alerts: number }> {
  console.log("[seed] creating demo monitors + 30 days of history…");
  await prisma.notificationLog.deleteMany();
  await prisma.alertEvent.deleteMany();
  await prisma.checkResult.deleteMany();
  await prisma.alertRule.deleteMany();
  await prisma.monitor.deleteMany();

  let checks = 0;
  let alerts = 0;
  const now = Date.now();

  for (const seedDef of SEEDS) {
    const monitor = await prisma.monitor.create({
      data: {
        name: seedDef.name,
        url: seedDef.url,
        type: seedDef.type,
        selector: seedDef.selector ?? null,
        intervalMin: seedDef.intervalMin,
        status: "OK",
      },
    });
    await prisma.alertRule.create({
      data: {
        monitorId: monitor.id,
        type: seedDef.rule.type,
        threshold: seedDef.rule.threshold ?? null,
        dropPercent: seedDef.rule.dropPercent ?? null,
        stockKeyword: seedDef.rule.stockKeyword ?? null,
        cooldownMinutes: seedDef.rule.cooldownMinutes,
        channels: JSON.stringify(seedDef.rule.channels),
      },
    });

    // 30 days of history at ~8 points/day → ~240 records per monitor
    const points = 96;
    let lastValue: number | null = null;
    let lastHash: string | null = null;
    let lastStock: boolean | null = null;
    let lastAlertAt: Date | null = null;
    let alertState = 0;

    for (let i = points; i >= 0; i--) {
      const ts = new Date(now - i * (30 * 86_400_000 / points));
      const h = seedDef.history(i, ts);
      await prisma.checkResult.create({
        data: {
          monitorId: monitor.id,
          state: h.error ? "FAILED" : "SUCCESS",
          value: h.value ?? null,
          inStock: h.inStock ?? null,
          hash: h.hash ?? null,
          httpCode: h.httpCode,
          responseTimeMs: h.responseTimeMs,
          error: h.error ?? null,
          createdAt: ts,
        },
      });
      checks++;
      if (h.value != null) lastValue = h.value;
      if (h.hash) lastHash = h.hash;
      if (h.inStock != null) lastStock = h.inStock;

      const shouldAlert = seedDef.triggerAlerts?.(i) ?? false;
      if (shouldAlert && (lastAlertAt === null || ts.getTime() - lastAlertAt.getTime() > seedDef.rule.cooldownMinutes * 60000)) {
        const event = await prisma.alertEvent.create({
          data: {
            monitorId: monitor.id,
            ruleType: seedDef.rule.type,
            message: `Demo alert #${++alertState}: ${seedDef.rule.type}`,
            oldValue: lastValue,
            newValue: lastValue,
            changePct: 0,
            createdAt: ts,
          },
        });
        for (const ch of seedDef.rule.channels) {
          await prisma.notificationLog.create({
            data: {
              alertEventId: event.id,
              channel: ch as never,
              state: "SIMULATED",
              recipient: ch === "TELEGRAM" ? "simulated-chat" : ch === "DISCORD" ? "simulated-webhook" : ch === "EMAIL" ? "simulated@local" : "mock://log",
              payload: `⚡ PricePulse Alert — ${seedDef.name}\nRule: ${seedDef.rule.type}\n(simulated demo alert)`,
              createdAt: ts,
            },
          });
          alerts++;
        }
        lastAlertAt = ts;
      }
    }

    const lastCheck = await prisma.checkResult.findFirst({
      where: { monitorId: monitor.id },
      orderBy: { createdAt: "desc" },
    });
    await prisma.monitor.update({
      where: { id: monitor.id },
      data: {
        lastValue,
        lastHash,
        lastStockState: lastStock,
        lastCheckedAt: lastCheck?.createdAt ?? null,
        lastHttpCode: lastCheck?.httpCode ?? null,
        status: "OK",
      },
    });
  }

  console.log(`[seed] done: ${SEEDS.length} monitors, ${checks} check results, ${alerts} simulated notifications`);
  return { monitors: SEEDS.length, checks, alerts };
}

// Allow `npx tsx prisma/seed.ts`
if (process.argv[1] && process.argv[1].endsWith("seed.ts")) {
  seed()
    .then(() => prisma.$disconnect())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
