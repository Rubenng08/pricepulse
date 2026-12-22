import type { MonitorType } from "./lib";

const STYLES: Record<MonitorType, string> = {
  PRICE: "bg-indigo-500/10 text-indigo-300 border-indigo-500/40",
  STOCK: "bg-emerald-500/10 text-emerald-400 border-emerald-500/40",
  CONTENT: "bg-amber-500/10 text-amber-400 border-amber-500/40",
};

const LABELS: Record<MonitorType, string> = {
  PRICE: "PRECIO",
  STOCK: "STOCK",
  CONTENT: "CONTENIDO",
};

export default function TypeBadge({ type }: { type: MonitorType }) {
  return (
    <span
      className={`pp-pop inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${STYLES[type]}`}
    >
      {LABELS[type]}
    </span>
  );
}
