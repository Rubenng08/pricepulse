import { extractBySelector } from "./extract";

/**
 * Stock/state detection: a monitor is "in stock" when the availability
 * keyword is present and no out-of-stock keyword matches nearby.
 */

const DEFAULT_OOS_KEYWORDS = ["agotado", "sin stock", "sold out", "out of stock", "unavailable", "no disponible", "not available"];

export type StockResult = {
  inStock: boolean | null;
  matchedKeyword: string | null;
};

export function detectStock(html: string, inStockKeyword?: string | null, selector?: string | null): StockResult {
  let region = html;
  if (selector) {
    const text = extractBySelector(html, selector);
    if (text === null) return { inStock: null, matchedKeyword: null };
    region = text;
  } else {
    region = html.replace(/<[^>]+>/g, " ");
  }
  const lower = region.toLowerCase();

  const oosMatch = DEFAULT_OOS_KEYWORDS.find((k) => lower.includes(k));
  if (inStockKeyword) {
    const hasKeyword = lower.includes(inStockKeyword.toLowerCase());
    if (oosMatch && !hasKeyword) return { inStock: false, matchedKeyword: oosMatch };
    return { inStock: hasKeyword, matchedKeyword: hasKeyword ? inStockKeyword : null };
  }
  if (oosMatch) return { inStock: false, matchedKeyword: oosMatch };
  return { inStock: null, matchedKeyword: null };
}
