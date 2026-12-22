import { describe, it, expect } from "vitest";
import { normalizePrice, detectCurrency } from "@/services/scraper/price";

describe("normalizePrice", () => {
  it('parses European format "1.299,99 €"', () => {
    expect(normalizePrice("1.299,99 €")).toBe(1299.99);
  });
  it('parses American format "$49.50"', () => {
    expect(normalizePrice("$49.50")).toBe(49.5);
  });
  it('parses prefixed euro "€ 120"', () => {
    expect(normalizePrice("€ 120")).toBe(120);
  });
  it('parses plain "120.00"', () => {
    expect(normalizePrice("120.00")).toBe(120);
  });
  it('parses thousands-comma "1,299"', () => {
    expect(normalizePrice("1,299")).toBe(1299);
  });
  it("returns null for invalid values", () => {
    expect(normalizePrice("")).toBeNull();
    expect(normalizePrice("agotado")).toBeNull();
    expect(normalizePrice("N/A")).toBeNull();
    expect(normalizePrice("---")).toBeNull();
  });
  it('treats "10,999" as thousands (3 trailing digits)', () => {
    expect(normalizePrice("10,999")).toBe(10999);
  });
});

describe("detectCurrency", () => {
  it("detects EUR, USD, GBP and ISO codes", () => {
    expect(detectCurrency("59,99 €")).toBe("EUR");
    expect(detectCurrency("$ 10")).toBe("USD");
    expect(detectCurrency("£40")).toBe("GBP");
    expect(detectCurrency("99 EUR")).toBe("EUR");
    expect(detectCurrency("99")).toBeNull();
  });
});
