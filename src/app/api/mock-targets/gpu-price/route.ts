import { NextResponse } from "next/server";

/**
 * MOCK TARGET — GPU price simulator (HTML).
 * Price fluctuates deterministically around a 30-day sinusoid + jitter so the
 * demo dataset and live checks are coherent. Alternate between euro formats.
 */

function pseudo(seed: number): number {
  const x = Math.sin(seed * 99991) * 43758.5453;
  return x - Math.floor(x);
}

function gpuPriceAt(dayIndex: number): number {
  const base = 599.99;
  const wave = Math.sin((dayIndex / 30) * Math.PI * 2) * 120;
  const jitter = (pseudo(dayIndex) - 0.5) * 24;
  return Math.round((base + wave + jitter) * 100) / 100;
}

function renderHtml(price: number): string {
  const fmt = pseudo(Math.floor(price)) > 0.5
    ? `${price.toFixed(2).replace(".", ",")} €`
    : `€ ${price.toFixed(2)}`;
  return `<!doctype html><html><head><title>TechMart — RTX 4070 Super</title></head>
<body>
  <main class="product-page">
    <h1>GPU NVIDIA RTX 4070 Super 12GB</h1>
    <div class="price-box"><span class="price" id="product-price">${fmt}</span>
      <span class="old-price">${(price * 1.15).toFixed(2).replace(".", ",")} €</span>
    </div>
    <button class="add-to-cart">Añadir al carrito</button>
    <p class="availability">En stock</p>
  </main>
</body></html>`;
}

export async function GET(): Promise<NextResponse> {
  const day = Math.floor(Date.now() / 86_400_000);
  const price = gpuPriceAt(day);
  return new NextResponse(renderHtml(price), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
