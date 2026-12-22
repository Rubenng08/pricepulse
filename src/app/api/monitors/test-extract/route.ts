import { NextRequest, NextResponse } from "next/server";
import { testExtractSchema } from "@/schemas/monitor";
import { safeFetchText } from "@/services/scraper/safeFetch";
import { extractFromBody } from "@/services/scraper/extract";
import { normalizePrice, detectCurrency } from "@/services/scraper/price";
import { detectStock } from "@/services/scraper/stock";

/** POST /api/monitors/test-extract — live "Probar extracción" in the form. */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const json = await req.json().catch(() => null);
  const parsed = testExtractSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 422 });
  }
  const { url, type, selector } = parsed.data;

  const res = await safeFetchText(url);
  if (!res.ok) {
    return NextResponse.json(
      { ok: false, httpCode: res.status, responseTimeMs: res.responseTimeMs, error: res.error },
      { status: 200 }
    );
  }

  const body = res.body ?? "";
  const outcome = extractFromBody(body, type, selector ?? null);
  let normalized: number | null = null;
  if (type === "PRICE" && outcome.value != null) normalized = normalizePrice(outcome.value);

  let stock: ReturnType<typeof detectStock> | null = null;
  if (type === "STOCK") stock = detectStock(body, null, selector ?? null);

  return NextResponse.json({
    ok: outcome.value != null || (type === "STOCK" && stock?.inStock !== null),
    httpCode: res.status,
    responseTimeMs: res.responseTimeMs,
    currency: outcome.value ? detectCurrency(outcome.value) : null,
    extracted: outcome.value,
    normalizedPrice: normalized,
    stock,
    hash: outcome.hash,
  });
}
