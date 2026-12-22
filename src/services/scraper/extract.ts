import * as cheerio from "cheerio";
import { createHash } from "node:crypto";

/**
 * Extraction layer: CSS selectors via cheerio for HTML, dot-notation paths
 * for JSON, plus SHA-256 content hashing for diff monitors.
 */

export type ExtractOutcome = {
  value: string | null; // raw extracted text
  hash: string | null; // SHA-256 of the relevant content
  jsonValue: number | string | null;
};

export function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

/** Extract text for a CSS selector from an HTML document. */
export function extractBySelector(html: string, selector: string): string | null {
  try {
    const $ = cheerio.load(html);
    const el = $(selector).first();
    if (el.length === 0) return null;
    return el.text().trim() || null;
  } catch {
    return null;
  }
}

/** Resolve a dot-notation path ("data.items.0.price") inside parsed JSON. */
export function extractByJsonPath(json: unknown, path: string): number | string | null {
  const parts = path.split(".").filter(Boolean);
  let current: unknown = json;
  for (const part of parts) {
    if (current === null || current === undefined) return null;
    if (Array.isArray(current)) {
      const idx = Number(part);
      if (Number.isNaN(idx) || idx < 0 || idx >= current.length) return null;
      current = current[idx];
    } else if (typeof current === "object") {
      current = (current as Record<string, unknown>)[part];
    } else {
      return null;
    }
  }
  if (typeof current === "number" || typeof current === "string") return current;
  if (typeof current === "object" && current !== null) {
    const obj = current as Record<string, unknown>;
    const nested = obj.amount ?? obj.value ?? obj.price;
    if (typeof nested === "number" || typeof nested === "string") return nested;
  }
  return null;
}

/** True when the body looks like JSON (object/array or valid JSON document). */
export function looksLikeJson(body: string): boolean {
  const t = body.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return false;
  try {
    JSON.parse(t);
    return true;
  } catch {
    return false;
  }
}

/**
 * Full extraction pipeline used by the scheduler.
 * - PRICE: selector → text (HTML) or JSON path → numeric value
 * - STOCK: keyword presence in the selected region (or whole body)
 * - CONTENT: SHA-256 of the selected region (or whole body)
 */
export function extractFromBody(
  body: string,
  type: "PRICE" | "STOCK" | "CONTENT",
  selector: string | null
): ExtractOutcome {
  if (type === "PRICE" && selector && looksLikeJson(body)) {
    try {
      const parsed: unknown = JSON.parse(body);
      const jsonValue = extractByJsonPath(parsed, selector);
      return { value: jsonValue === null ? null : String(jsonValue), hash: null, jsonValue };
    } catch {
      return { value: null, hash: null, jsonValue: null };
    }
  }

  let region = body;
  if (selector) {
    const text = extractBySelector(body, selector);
    if (text === null) return { value: null, hash: null, jsonValue: null };
    region = text;
  }

  if (type === "CONTENT") {
    return { value: region.slice(0, 400), hash: sha256(region), jsonValue: null };
  }

  // PRICE (HTML) / STOCK both operate on text
  const text = selector ? region : body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return { value: text.slice(0, 400), hash: null, jsonValue: null };
}
