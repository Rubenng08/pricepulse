import { prisma } from "@/lib/prisma";
import { safeFetchText } from "@/services/scraper/safeFetch";
import { extractFromBody } from "@/services/scraper/extract";
import { detectStock } from "@/services/scraper/stock";
import { normalizePrice, detectCurrency } from "@/services/scraper/price";
import { evaluateRule, cooldownAllows } from "@/services/alerts/evaluator";
import { dispatchNotification } from "@/services/notifications/dispatcher";
import { renderAlertMessage } from "@/services/notifications";
import { getEnv } from "@/lib/env";
import type { Channel, AlertRuleType } from "@/schemas/monitor";

/**
 * Scheduler engine: executes one check of a monitor (with DB-level locking so
 * two workers never process the same monitor concurrently), stores the
 * CheckResult, evaluates the alert rule and dispatches notifications
 * respecting the cooldown.
 */

const LOCK_STALE_MS = 120_000;

function lockIsStale(lockedAt: Date | null): boolean {
  if (!lockedAt) return false;
  return Date.now() - lockedAt.getTime() > LOCK_STALE_MS;
}

export type CheckOutcome = {
  monitorId: string;
  state: "SUCCESS" | "FAILED";
  value?: number | null;
  httpCode?: number | null;
  responseTimeMs?: number | null;
  alertTriggered?: boolean;
  error?: string | null;
  skipped?: string;
};

/** Atomically claim a monitor by setting lockedAt (DB-level concurrency control). */
export async function claimMonitor(monitorId: string): Promise<boolean> {
  const monitor = await prisma.monitor.findUnique({ where: { id: monitorId } });
  if (!monitor) return false;
  if (monitor.lockedAt && !lockIsStale(monitor.lockedAt)) return false;
  const updated = await prisma.monitor.updateMany({
    where: { id: monitorId, OR: [{ lockedAt: null }, { lockedAt: { lt: new Date(Date.now() - LOCK_STALE_MS) } }] },
    data: { lockedAt: new Date() },
  });
  return updated.count === 1;
}

export async function releaseMonitor(monitorId: string): Promise<void> {
  await prisma.monitor.update({ where: { id: monitorId }, data: { lockedAt: null } });
}

/** Run a single check + evaluation for one monitor. Never throws. */
export async function runCheck(monitorId: string): Promise<CheckOutcome> {
  const monitor = await prisma.monitor.findUnique({ where: { id: monitorId }, include: { alertRule: true } });
  if (!monitor) return { monitorId, state: "FAILED", error: "Monitor not found" };
  if (monitor.isPaused) return { monitorId, state: "FAILED", skipped: "PAUSED", error: null };

  const claimed = await claimMonitor(monitorId);
  if (!claimed) return { monitorId, state: "FAILED", skipped: "LOCKED", error: "Another worker holds the lock" };

  try {
    const fetchRes = await safeFetchText(monitor.url);
    const now = new Date();

    if (!fetchRes.ok) {
      await prisma.checkResult.create({
        data: {
          monitorId,
          state: "FAILED",
          httpCode: fetchRes.status || null,
          responseTimeMs: fetchRes.responseTimeMs || null,
          error: fetchRes.error ?? "Fetch failed",
        },
      });
      await prisma.monitor.update({
        where: { id: monitorId },
        data: { status: "ERROR", lastCheckedAt: now, lastHttpCode: fetchRes.status || null },
      });
      const alertRes = await evaluateHttpError(monitor.id, fetchRes.status, fetchRes.error ?? "Fetch failed", now);
      return { monitorId, state: "FAILED", httpCode: fetchRes.status || null, responseTimeMs: fetchRes.responseTimeMs || null, error: fetchRes.error, alertTriggered: alertRes };
    }

    const body = fetchRes.body ?? "";
    const outcome = extractFromBody(body, monitor.type, monitor.selector);

    let value: number | null = null;
    let inStock: boolean | null = null;
    if (monitor.type === "PRICE" && outcome.value != null) {
      value = normalizePrice(outcome.value);
      if (value === null) {
        await persistFailed(monitorId, now, fetchRes, `Could not parse price from "${outcome.value.slice(0, 120)}"`);
        return { monitorId, state: "FAILED", httpCode: fetchRes.status, responseTimeMs: fetchRes.responseTimeMs, error: "Price parse failed", alertTriggered: false };
      }
    }
    if (monitor.type === "STOCK") {
      const stock = detectStock(body, monitor.alertRule?.stockKeyword, monitor.selector);
      inStock = stock.inStock;
    }

    await prisma.checkResult.create({
      data: {
        monitorId,
        state: "SUCCESS",
        value,
        inStock,
        hash: outcome.hash,
        httpCode: fetchRes.status,
        responseTimeMs: fetchRes.responseTimeMs,
        extracted: outcome.value,
      },
    });

    const dataUpdate: Record<string, unknown> = {
      status: "OK" as const,
      lastCheckedAt: now,
      lastHttpCode: fetchRes.status,
    };
    if (value != null) dataUpdate.lastValue = value;
    if (inStock != null) dataUpdate.lastStockState = inStock;
    if (outcome.hash) dataUpdate.lastHash = outcome.hash;
    await prisma.monitor.update({ where: { id: monitorId }, data: dataUpdate });

    const alertTriggered = await evaluateAlerts(monitor.id, { value, inStock, hash: outcome.hash, httpCode: fetchRes.status }, now);
    return {
      monitorId,
      state: "SUCCESS",
      value,
      httpCode: fetchRes.status,
      responseTimeMs: fetchRes.responseTimeMs,
      alertTriggered,
    };
  } catch (err) {
    const msg = (err as Error).message ?? String(err);
    await persistFailed(monitorId, new Date(), null, msg);
    await prisma.monitor.update({ where: { id: monitorId }, data: { status: "ERROR", lastCheckedAt: new Date() } });
    return { monitorId, state: "FAILED", error: msg };
  } finally {
    await releaseMonitor(monitorId);
  }
}

async function persistFailed(monitorId: string, now: Date, fetchRes: { status: number; responseTimeMs: number } | null, error: string) {
  await prisma.checkResult.create({
    data: {
      monitorId,
      state: "FAILED",
      httpCode: fetchRes?.status ?? null,
      responseTimeMs: fetchRes?.responseTimeMs ?? null,
      error,
    },
  });
}

/** Evaluate the monitor's rule and fire (deduplicated) notifications. */
async function evaluateAlerts(
  monitorId: string,
  current: { value: number | null; inStock: boolean | null; hash: string | null; httpCode: number },
  now: Date
): Promise<boolean> {
  const monitor = await prisma.monitor.findUnique({ where: { id: monitorId }, include: { alertRule: true } });
  if (!monitor?.alertRule || monitor.isPaused) return false;
  const rule = monitor.alertRule;

  // HTTP_ERROR has its own path; skip here on success codes.
  const result = evaluateRule({
    ruleType: rule.type,
    threshold: rule.threshold,
    dropPercent: rule.dropPercent,
    oldValue: monitor.lastValue,
    newValue: current.value,
    oldStock: monitor.lastStockState,
    newStock: current.inStock,
    oldHash: monitor.lastHash,
    newHash: current.hash,
    httpCode: current.httpCode,
  });

  // Baseline for PRICE_DROP_PERCENT: running mean of last 20 prices.
  let changePct = result.changePct;
  if (rule.type === "PRICE_DROP_PERCENT" && current.value != null) {
    const history = await prisma.checkResult.findMany({
      where: { monitorId, state: "SUCCESS", value: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    const prices = history.map((h) => h.value as number);
    const mean = prices.reduce((a, b) => a + b, 0) / (prices.length || 1);
    const alt = evaluateRule({
      ruleType: rule.type,
      dropPercent: rule.dropPercent,
      oldValue: monitor.lastValue,
      baselineValue: mean,
      newValue: current.value,
    });
    if (alt.triggered) Object.assign(result, alt, { changePct: alt.changePct });
    if (changePct === undefined && monitor.lastValue) {
      changePct = ((current.value - monitor.lastValue) / monitor.lastValue) * 100;
    }
  }

  if (!result.triggered) return false;

  const stateKey = `${rule.type}:${monitor.type === "PRICE" ? current.value : monitor.type === "STOCK" ? String(current.inStock) : current.hash?.slice(0, 12) ?? ""}`;
  const decision = cooldownAllows({
    now,
    cooldownMinutes: rule.cooldownMinutes,
    lastAlertAt: rule.lastAlertAt,
    lastAlertState: rule.lastAlertState,
    currentStateKey: stateKey,
  });
  if (!decision.allowed) {
    console.log(`[alerts] ${monitor.name}: suppressed — ${decision.reason}`);
    return false;
  }

  const event = await prisma.alertEvent.create({
    data: {
      monitorId,
      ruleId: rule.id,
      ruleType: rule.type,
      message: result.reason,
      oldValue: monitor.lastValue,
      newValue: current.value,
      changePct: changePct ?? null,
    },
  });

  const message = renderAlertMessage({
    monitor,
    event: { ruleType: rule.type, message: result.reason, oldValue: monitor.lastValue, newValue: current.value, changePct: changePct ?? null },
  });

  let channels: Channel[] = [];
  try {
    channels = JSON.parse(rule.channels) as Channel[];
  } catch {
    channels = ["MOCK"];
  }
  if (channels.length === 0) channels = ["MOCK"];

  await dispatchNotification({ alertEventId: event.id, channels, message });

  await prisma.alertRule.update({
    where: { id: rule.id },
    data: { lastAlertAt: now, lastAlertState: stateKey },
  });
  await prisma.monitor.update({ where: { id: monitorId }, data: { status: "ALERT" } });
  return true;
}

/** HTTP_ERROR path: fire when the fetch failed or returned >= 400. */
async function evaluateHttpError(monitorId: string, httpCode: number, error: string, now: Date): Promise<boolean> {
  const monitor = await prisma.monitor.findUnique({ where: { id: monitorId }, include: { alertRule: true } });
  if (!monitor?.alertRule) return false;
  const rule = monitor.alertRule;
  if (rule.type !== "HTTP_ERROR") {
    await prisma.monitor.update({ where: { id: monitorId }, data: { status: "ERROR" } });
    return false;
  }
  const result = evaluateRule({ ruleType: "HTTP_ERROR" as AlertRuleType, httpCode: httpCode || 0 });
  if (!result.triggered) return false;

  const stateKey = `HTTP_ERROR:${httpCode || "net"}`;
  const decision = cooldownAllows({
    now,
    cooldownMinutes: rule.cooldownMinutes,
    lastAlertAt: rule.lastAlertAt,
    lastAlertState: rule.lastAlertState,
    currentStateKey: stateKey,
  });
  if (!decision.allowed) return false;

  const event = await prisma.alertEvent.create({
    data: { monitorId, ruleId: rule.id, ruleType: "HTTP_ERROR", message: `${result.reason} — ${error}` },
  });
  const message = renderAlertMessage({
    monitor,
    event: { ruleType: rule.type, message: `${result.reason} — ${error}`, oldValue: null, newValue: null, changePct: null },
  });
  let channels: Channel[] = [];
  try {
    channels = JSON.parse(rule.channels) as Channel[];
  } catch {
    channels = ["MOCK"];
  }
  if (channels.length === 0) channels = ["MOCK"];
  await dispatchNotification({ alertEventId: event.id, channels, message });
  await prisma.alertRule.update({ where: { id: rule.id }, data: { lastAlertAt: now, lastAlertState: stateKey } });
  await prisma.monitor.update({ where: { id: monitorId }, data: { status: "ALERT" } });
  return true;
}

/**
 * Scheduler tick: pick every due, unpaused monitor and check them with a
 * bounded concurrency pool.
 */
export async function runDueChecks(now: Date = new Date()): Promise<CheckOutcome[]> {
  const env = getEnv();
  const monitors = await prisma.monitor.findMany({
    where: {
      isPaused: false,
      OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lte: new Date(now.getTime() - 0) } }],
    },
    select: { id: true, intervalMin: true, lastCheckedAt: true, lockedAt: true },
  });

  const due = monitors.filter((m) => {
    if (m.lockedAt && !lockIsStale(m.lockedAt)) return false;
    if (!m.lastCheckedAt) return true;
    return now.getTime() - m.lastCheckedAt.getTime() >= m.intervalMin * 60000;
  });

  return runPool(due.map((m) => m.id), env.WORKER_CONCURRENCY);
}

/** Bounded-concurrency execution pool. */
export async function runPool(ids: string[], concurrency: number): Promise<CheckOutcome[]> {
  const results: CheckOutcome[] = [];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, Math.max(ids.length, 1)) }, async () => {
    for (;;) {
      const idx = cursor++;
      if (idx >= ids.length) return;
      results.push(await runCheck(ids[idx]));
    }
  });
  await Promise.all(workers);
  return results;
}

/** Force a check of a specific monitor from the UI ("Comprobar ahora"). */
export async function runMonitorNow(monitorId: string): Promise<CheckOutcome> {
  return runCheck(monitorId);
}
