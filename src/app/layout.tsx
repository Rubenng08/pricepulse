import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "PricePulse — Monitorización de precios y contenido",
  description: "Vigila precios, stock y cambios de contenido con alertas en tiempo real.",
};

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/", label: "Monitores" },
  { href: "/monitors/new", label: "Nuevo monitor" },
  { href: "/alerts", label: "Alertas" },
  { href: "/settings", label: "Ajustes" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen font-sans text-[#e6e8ef] antialiased">
        <div className="pp-ambient" aria-hidden>
          <div className="pp-aurora" />
        </div>
        <div className="flex min-h-screen flex-col">
          <header className="sticky top-0 z-40 border-b border-white/5 bg-[#0a0b10]/75 backdrop-blur-xl">
            <nav
              className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6"
              aria-label="Navegación principal"
            >
              <Link href="/" className="pp-anim group flex items-center gap-2 text-lg font-semibold tracking-tight">
                <span
                  aria-hidden
                  className="pp-logo-glow bg-gradient-to-br from-indigo-400 to-violet-500 bg-clip-text text-transparent transition-transform duration-300 group-hover:scale-110"
                >
                  ⚡
                </span>
                <span className="bg-gradient-to-r from-white to-indigo-200 bg-clip-text text-transparent">
                  PricePulse
                </span>
              </Link>
              <ul className="flex items-center gap-1 overflow-x-auto text-sm">
                {NAV.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="pp-btn inline-flex items-center rounded-lg px-3 py-1.5 text-muted transition-colors hover:bg-white/[0.06] hover:text-[#e6e8ef]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="pp-slide hidden items-center gap-2 rounded-full border border-ok/30 bg-ok/[0.07] px-3 py-1 text-xs font-medium text-ok sm:inline-flex">
                <span className="pp-live inline-block h-1.5 w-1.5 rounded-full bg-ok" aria-hidden />
                Sistema en vivo
              </div>
            </nav>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
          <footer className="mt-auto border-t border-white/5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <p className="mx-auto max-w-7xl px-4 text-xs text-muted sm:px-6">
              PricePulse — monitorización de precios, stock y contenido.
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
