/**
 * Price normalization: handles European ("1.299,99 €"), American
 * ("$49.50"), prefixed ("€ 120") and bare formats. Returns null for
 * values that cannot be parsed unambiguously.
 */

const CURRENCY_SYMBOLS = ["€", "$", "£", "¥"] as const;

export function detectCurrency(input: string): string | null {
  for (const sym of CURRENCY_SYMBOLS) if (input.includes(sym)) return sym === "€" ? "EUR" : sym === "$" ? "USD" : sym === "£" ? "GBP" : "JPY";
  const iso = input.match(/\b(EUR|USD|GBP|JPY)\b/i);
  return iso ? iso[1].toUpperCase() : null;
}

export function normalizePrice(raw: string): number | null {
  if (!raw) return null;
  let s = raw.replace(/\s|\u00a0/g, "");

  // Keep digits, separators, minus
  s = s.replace(/[^0-9.,-]/g, "");
  if (!s) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");

  if (lastComma !== -1 && lastDot !== -1) {
    // Both present: the rightmost one is the decimal separator.
    if (lastComma > lastDot) {
      // 1.299,99 → European
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      // 1,299.99 → American
      s = s.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    // Comma only: decimal separator if ≤2 digits follow and it's the last comma group,
    // otherwise thousands separator.
    const after = s.length - lastComma - 1;
    const commaCount = (s.match(/,/g) ?? []).length;
    if (commaCount === 1 && after > 0 && after <= 2) {
      s = s.replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
  }
  // Dot only: American decimal (or thousands like 1.299 → ambiguous, treat as decimal
  // only when ≤2 digits follow; otherwise thousands).
  else if (lastDot !== -1) {
    const after = s.length - lastDot - 1;
    const dotCount = (s.match(/\./g) ?? []).length;
    if (!(dotCount === 1 && after > 0 && after <= 2)) {
      s = s.replace(/\./g, "");
    }
  }

  const value = Number(s);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100) / 100;
}

export function formatPrice(value: number, currency: string | null): string {
  if (!currency) return String(value);
  return `${value.toFixed(2)} ${currency}`;
}
