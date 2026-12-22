import { describe, it, expect } from "vitest";
import { sha256, extractBySelector, extractByJsonPath, extractFromBody, looksLikeJson } from "@/services/scraper/extract";

describe("hash & change detection", () => {
  it("produces stable SHA-256 for identical content", () => {
    expect(sha256("hello")).toBe(sha256("hello"));
    expect(sha256("hello")).toMatch(/^[a-f0-9]{64}$/);
  });
  it("produces different hashes for different content", () => {
    expect(sha256("hello")).not.toBe(sha256("hello "));
  });
});

describe("extractBySelector (cheerio)", () => {
  const html = `<html><body><div class="price-box"><span id="p">1.299,99 €</span></div></body></html>`;
  it("extracts text by CSS selector", () => {
    expect(extractBySelector(html, "#p")).toBe("1.299,99 €");
  });
  it("returns null for missing selector", () => {
    expect(extractBySelector(html, ".nope")).toBeNull();
  });
  it("returns null for invalid selector", () => {
    expect(extractBySelector(html, "###")).toBeNull();
  });
});

describe("extractByJsonPath (dot notation)", () => {
  const json = { data: { items: [{ price: 49.99, name: "x" }], status: "ok" } };
  it("resolves numeric and string paths incl. array indices", () => {
    expect(extractByJsonPath(json, "data.items.0.price")).toBe(49.99);
    expect(extractByJsonPath(json, "data.status")).toBe("ok");
  });
  it("returns null for missing paths", () => {
    expect(extractByJsonPath(json, "data.items.5.price")).toBeNull();
    expect(extractByJsonPath(json, "missing.path")).toBeNull();
  });
  it("unwraps {amount|value|price} objects", () => {
    expect(extractByJsonPath({ a: { amount: 12 } }, "a")).toBe(12);
  });
});

describe("extractFromBody", () => {
  it("extracts PRICE from JSON via dot path", () => {
    const out = extractFromBody('{"price": 89.5}', "PRICE", "price");
    expect(out.value).toBe("89.5");
    expect(out.jsonValue).toBe(89.5);
  });
  it("computes hash for CONTENT monitors", () => {
    const out = extractFromBody("<div>stable text</div>", "CONTENT", "div");
    expect(out.hash).toMatch(/^[a-f0-9]{64}$/);
    expect(out.value).toBe("stable text");
  });
  it("returns null value when selector missing", () => {
    expect(extractFromBody("<div></div>", "PRICE", ".nope").value).toBeNull();
  });
});

describe("looksLikeJson", () => {
  it("detects JSON documents", () => {
    expect(looksLikeJson('{"a":1}')).toBe(true);
    expect(looksLikeJson("[1,2,3]")).toBe(true);
    expect(looksLikeJson("<html></html>")).toBe(false);
    expect(looksLikeJson("{broken")).toBe(false);
  });
});
