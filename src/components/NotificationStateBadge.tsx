import type { NotifState } from "./lib";

const STYLES: Record<NotifState, string> = {
  SENT: "bg-ok/10 text-ok border-ok/40",
  SIMULATED: "bg-sky-500/10 text-sky-400 border-sky-500/40",
  FAILED: "bg-bad/10 text-bad border-bad/40",
};

const LABELS: Record<NotifState, string> = {
  SENT: "ENVIADA",
  SIMULATED: "SIMULADA",
  FAILED: "FALLIDA",
};

export default function NotificationStateBadge({ state }: { state: NotifState }) {
  return (
    <span
      className={`pp-pop inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${STYLES[state]}`}
    >
      {LABELS[state]}
    </span>
  );
}
