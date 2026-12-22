import { describe, it, expect } from "vitest";
import { mockNotifier } from "@/services/notifications/mock";
import { renderAlertMessage } from "@/services/notifications";

describe("mock notifier (mandatory deterministic mode)", () => {
  it("always returns SIMULATED without touching the network", async () => {
    const notifier = mockNotifier();
    expect(notifier.isConfigured()).toBe(true);
    const res = await notifier.send("test message");
    expect(res.state).toBe("SIMULATED");
    expect(res.payload).toBe("test message");
    expect(res.error).toBeUndefined();
  });
  it("handles empty and unicode payloads", async () => {
    const res = await mockNotifier().send("");
    expect(res.state).toBe("SIMULATED");
    const res2 = await mockNotifier().send("⚡ 1.299,99 € → 1.199,99 €");
    expect(res2.payload).toContain("1.199,99");
  });
});

describe("renderAlertMessage", () => {
  it("includes title, rule, delta and link", () => {
    const msg = renderAlertMessage({
      monitor: { name: "GPU", url: "https://example.com/gpu" },
      event: { ruleType: "PRICE_BELOW", message: "Price 499 below threshold 520", oldValue: 540, newValue: 499, changePct: null },
    });
    expect(msg).toContain("PricePulse Alert — GPU");
    expect(msg).toContain("PRICE_BELOW");
    expect(msg).toContain("540 → 499");
    expect(msg).toContain("https://example.com/gpu");
  });
  it("computes signed percentage when not provided", () => {
    const msg = renderAlertMessage({
      monitor: { name: "X", url: "u" },
      event: { ruleType: "PRICE_BELOW", message: "m", oldValue: 100, newValue: 90, changePct: null },
    });
    expect(msg).toContain("-10.0%");
  });
});
