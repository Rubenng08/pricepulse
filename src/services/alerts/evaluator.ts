import type { AlertRuleType } from "@/schemas/monitor";

/**
 * Pure alert-rule evaluator — no DB, no network. Easy to unit-test.
 * The scheduler feeds it the previous + current observation and decides
 * whether an alert should fire.
 */

export type EvalContext = {
  ruleType: AlertRuleType;
  threshold?: number | null;
  dropPercent?: number | null;
  oldValue?: number | null; // previous price
  baselineValue?: number | null; // e.g. running mean for drop-percent
  newValue?: number | null; // current price
  oldStock?: boolean | null;
  newStock?: boolean | null;
  oldHash?: string | null;
  newHash?: string | null;
  httpCode?: number | null;
};

export type EvalResult = {
  triggered: boolean;
  reason: string;
  changePct?: number;
};

export function evaluateRule(ctx: EvalContext): EvalResult {
  switch (ctx.ruleType) {
    case "PRICE_BELOW": {
      if (ctx.newValue == null) return { triggered: false, reason: "No price extracted" };
      const t = ctx.threshold;
      if (t == null) return { triggered: false, reason: "Missing threshold" };
      if (ctx.newValue < t) {
        return { triggered: true, reason: `Price ${ctx.newValue} is below threshold ${t}` };
      }
      return { triggered: false, reason: `Price ${ctx.newValue} above threshold ${t}` };
    }
    case "PRICE_ABOVE": {
      if (ctx.newValue == null) return { triggered: false, reason: "No price extracted" };
      const t = ctx.threshold;
      if (t == null) return { triggered: false, reason: "Missing threshold" };
      if (ctx.newValue > t) {
        return { triggered: true, reason: `Price ${ctx.newValue} is above threshold ${t}` };
      }
      return { triggered: false, reason: `Price ${ctx.newValue} below threshold ${t}` };
    }
    case "PRICE_DROP_PERCENT": {
      if (ctx.newValue == null) return { triggered: false, reason: "No price extracted" };
      const baseline = ctx.baselineValue ?? ctx.oldValue;
      if (baseline == null || baseline <= 0) return { triggered: false, reason: "No baseline price" };
      const drop = ctx.dropPercent;
      if (drop == null || drop <= 0) return { triggered: false, reason: "Missing dropPercent" };
      const changePct = ((ctx.newValue - baseline) / baseline) * 100;
      if (changePct <= -drop) {
        return {
          triggered: true,
          reason: `Price dropped ${Math.abs(changePct).toFixed(1)}% (${baseline} → ${ctx.newValue})`,
          changePct,
        };
      }
      return { triggered: false, reason: `Drop ${changePct.toFixed(1)}% below ${drop}% threshold`, changePct };
    }
    case "IN_STOCK": {
      if (ctx.newStock !== true) return { triggered: false, reason: "Still out of stock" };
      if (ctx.oldStock === true) return { triggered: false, reason: "Already in stock (no state change)" };
      return { triggered: true, reason: "Product is back in stock" };
    }
    case "OUT_OF_STOCK": {
      if (ctx.newStock !== false) return { triggered: false, reason: "Still in stock" };
      if (ctx.oldStock === false) return { triggered: false, reason: "Already out of stock (no state change)" };
      return { triggered: true, reason: "Product went out of stock" };
    }
    case "CONTENT_CHANGED": {
      if (!ctx.newHash) return { triggered: false, reason: "No content hash computed" };
      if (!ctx.oldHash) return { triggered: false, reason: "First check — baseline stored" };
      if (ctx.oldHash !== ctx.newHash) return { triggered: true, reason: "Content hash changed" };
      return { triggered: false, reason: "Content unchanged" };
    }
    case "HTTP_ERROR": {
      const code = ctx.httpCode;
      if (code == null || code === 0) return { triggered: true, reason: "Request failed (network error)" };
      if (code >= 400) return { triggered: true, reason: `HTTP error ${code}` };
      return { triggered: false, reason: `HTTP ${code} OK` };
    }
    default:
      return { triggered: false, reason: "Unknown rule type" };
  }
}

/**
 * Cooldown / anti-spam logic (pure):
 * An alert may fire only when either
 *  - the state key changed since the last alert (state transition), or
 *  - cooldownMinutes have elapsed since lastAlertAt.
 */
export type CooldownInput = {
  now: Date;
  cooldownMinutes: number;
  lastAlertAt?: Date | null;
  lastAlertState?: string | null;
  currentStateKey: string;
};

export type CooldownDecision = {
  allowed: boolean;
  reason: string;
};

export function cooldownAllows(input: CooldownInput): CooldownDecision {
  const { now, cooldownMinutes, lastAlertAt, lastAlertState, currentStateKey } = input;
  const stateChanged = lastAlertState != null && lastAlertState !== currentStateKey;
  if (lastAlertAt == null) return { allowed: true, reason: "No previous alert" };
  const elapsedMs = now.getTime() - lastAlertAt.getTime();
  const elapsedMin = elapsedMs / 60000;
  if (stateChanged) return { allowed: true, reason: "State transition since last alert" };
  if (elapsedMin >= cooldownMinutes) {
    return { allowed: true, reason: `Cooldown of ${cooldownMinutes}min elapsed (${elapsedMin.toFixed(1)}min)` };
  }
  return {
    allowed: false,
    reason: `Suppressed: same state, cooldown active (${elapsedMin.toFixed(1)}/${cooldownMinutes}min)`,
  };
}
