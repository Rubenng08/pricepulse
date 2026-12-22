import type { MonitorStatus } from "./lib";

const STYLES: Record<MonitorStatus, string> = {
  OK: "bg-ok/10 text-ok border-ok/40",
  ALERT: "bg-warn/10 text-warn border-warn/40",
  ERROR: "bg-bad/10 text-bad border-bad/40",
  PAUSED: "bg-muted/10 text-muted border-muted/40",
  PENDING: "bg-sky-500/10 text-sky-400 border-sky-500/40",
};

const DOTS: Record<MonitorStatus, string> = {
  OK: "bg-ok pp-dot-ok",
  ALERT: "bg-warn pp-dot-warn",
  ERROR: "bg-bad pp-dot-bad",
  PAUSED: "bg-muted",
  PENDING: "bg-sky-400 pp-dot-warn",
};

export default function StatusBadge({ status }: { status: MonitorStatus }) {
  return (
    <span
      className={`pp-pop inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${STYLES[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[status]}`} aria-hidden />
      {status}
    </span>
  );
}
