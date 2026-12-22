import { describe, it, expect } from "vitest";
import { evaluateRule, cooldownAllows } from "@/services/alerts/evaluator";
import type { EvalContext } from "@/services/alerts/evaluator";

function base(overrides: Partial<EvalContext>): EvalContext {
  return { ruleType: "PRICE_BELOW", ...overrides };
}

describe("evaluateRule", () => {
  it("PRICE_BELOW fires under threshold", () => {
    expect(evaluateRule(base({ ruleType: "PRICE_BELOW", threshold: 150, newValue: 149.99 })).triggered).toBe(true);
  });
  it("PRICE_BELOW does not fire at/above threshold", () => {
    expect(evaluateRule(base({ ruleType: "PRICE_BELOW", threshold: 150, newValue: 150 })).triggered).toBe(false);
    expect(evaluateRule(base({ ruleType: "PRICE_BELOW", threshold: 150, newValue: 180 })).triggered).toBe(false);
  });
  it("PRICE_ABOVE fires over threshold", () => {
    expect(evaluateRule(base({ ruleType: "PRICE_ABOVE", threshold: 100, newValue: 120 })).triggered).toBe(true);
    expect(evaluateRule(base({ ruleType: "PRICE_ABOVE", threshold: 100, newValue: 99 })).triggered).toBe(false);
  });
  it("PRICE_BELOW with missing price does not fire", () => {
    expect(evaluateRule(base({ ruleType: "PRICE_BELOW", threshold: 100, newValue: null })).triggered).toBe(false);
  });
  it("PRICE_DROP_PERCENT fires on a 10% drop vs baseline", () => {
    const r = evaluateRule(base({ ruleType: "PRICE_DROP_PERCENT", dropPercent: 10, baselineValue: 100, oldValue: 100, newValue: 89 }));
    expect(r.triggered).toBe(true);
    expect(r.changePct).toBeCloseTo(-11);
  });
  it("PRICE_DROP_PERCENT does not fire on small drops", () => {
    expect(evaluateRule(base({ ruleType: "PRICE_DROP_PERCENT", dropPercent: 10, baselineValue: 100, newValue: 95 })).triggered).toBe(false);
  });
  it("IN_STOCK fires only on false→true transition", () => {
    expect(evaluateRule(base({ ruleType: "IN_STOCK", oldStock: false, newStock: true })).triggered).toBe(true);
    expect(evaluateRule(base({ ruleType: "IN_STOCK", oldStock: true, newStock: true })).triggered).toBe(false);
    expect(evaluateRule(base({ ruleType: "IN_STOCK", oldStock: null, newStock: false })).triggered).toBe(false);
  });
  it("OUT_OF_STOCK fires only on true→false transition", () => {
    expect(evaluateRule(base({ ruleType: "OUT_OF_STOCK", oldStock: true, newStock: false })).triggered).toBe(true);
    expect(evaluateRule(base({ ruleType: "OUT_OF_STOCK", oldStock: false, newStock: false })).triggered).toBe(false);
  });
  it("CONTENT_CHANGED fires on hash change, not on first check", () => {
    expect(evaluateRule(base({ ruleType: "CONTENT_CHANGED", oldHash: "a", newHash: "b" })).triggered).toBe(true);
    expect(evaluateRule(base({ ruleType: "CONTENT_CHANGED", oldHash: "a", newHash: "a" })).triggered).toBe(false);
    expect(evaluateRule(base({ ruleType: "CONTENT_CHANGED", oldHash: null, newHash: "b" })).triggered).toBe(false);
  });
  it("HTTP_ERROR fires on >=400 and network failures", () => {
    expect(evaluateRule(base({ ruleType: "HTTP_ERROR", httpCode: 404 })).triggered).toBe(true);
    expect(evaluateRule(base({ ruleType: "HTTP_ERROR", httpCode: 503 })).triggered).toBe(true);
    expect(evaluateRule(base({ ruleType: "HTTP_ERROR", httpCode: null })).triggered).toBe(true);
    expect(evaluateRule(base({ ruleType: "HTTP_ERROR", httpCode: 200 })).triggered).toBe(false);
  });
});

describe("cooldownAllows", () => {
  const now = new Date("2026-01-01T12:00:00Z");
  it("allows the first alert", () => {
    expect(cooldownAllows({ now, cooldownMinutes: 60, lastAlertAt: null, currentStateKey: "A" }).allowed).toBe(true);
  });
  it("suppresses repeated same-state alerts within cooldown", () => {
    const decision = cooldownAllows({
      now,
      cooldownMinutes: 60,
      lastAlertAt: new Date(now.getTime() - 10 * 60000),
      lastAlertState: "A",
      currentStateKey: "A",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toContain("Suppressed");
  });
  it("allows after cooldown elapsed", () => {
    const decision = cooldownAllows({
      now,
      cooldownMinutes: 60,
      lastAlertAt: new Date(now.getTime() - 61 * 60000),
      lastAlertState: "A",
      currentStateKey: "A",
    });
    expect(decision.allowed).toBe(true);
  });
  it("always allows on state transition even inside cooldown", () => {
    const decision = cooldownAllows({
      now,
      cooldownMinutes: 60,
      lastAlertAt: new Date(now.getTime() - 5 * 60000),
      lastAlertState: "A",
      currentStateKey: "B",
    });
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toContain("transition");
  });
});
