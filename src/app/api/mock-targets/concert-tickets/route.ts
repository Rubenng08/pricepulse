import { NextResponse } from "next/server";

/**
 * MOCK TARGET — concert tickets (HTML, stock toggles over time).
 * Flips between "Agotado" and "Comprar entradas" roughly every 2 hours.
 */

function ticketsInStock(): boolean {
  const slot = Math.floor(Date.now() / (2 * 3_600_000));
  return slot % 2 === 0;
}

function renderHtml(inStock: boolean): string {
  return `<!doctype html><html><head><title>TicketLive — Marea Tour 2026</title></head>
<body>
  <section class="event">
    <h1>MAREA — Gira 20 años · Madrid</h1>
    <p class="event-date">Viernes 14 de agosto de 2026 · 21:00</p>
    <div class="ticket-status">${inStock ? `<a class="buy-button" href="/checkout">Comprar entradas</a>` : `<span class="soldout">Agotado</span>`}</div>
  </section>
</body></html>`;
}

export async function GET(): Promise<NextResponse> {
  return new NextResponse(renderHtml(ticketsInStock()), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
