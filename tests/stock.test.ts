import { describe, it, expect } from "vitest";
import { detectStock } from "@/services/scraper/stock";

describe("detectStock", () => {
  it("detects out-of-stock keywords in HTML", () => {
    const html = `<div class="ticket-status"><span class="soldout">Agotado</span></div>`;
    expect(detectStock(html, "Comprar entradas", ".ticket-status")).toEqual({ inStock: false, matchedKeyword: "agotado" });
  });
  it("detects in-stock via the configured keyword", () => {
    const html = `<div class="ticket-status"><a class="buy-button">Comprar entradas</a></div>`;
    expect(detectStock(html, "Comprar entradas", ".ticket-status").inStock).toBe(true);
  });
  it("returns null when the selector is missing", () => {
    expect(detectStock("<div></div>", "Comprar", ".ticket-status").inStock).toBeNull();
  });
  it("handles English keywords too", () => {
    expect(detectStock("<p>Sold out</p>", null, null).inStock).toBe(false);
    expect(detectStock("<p>Out of stock</p>", null, null).inStock).toBe(false);
  });
});
