interface KpiCardProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "ok" | "warn" | "bad";
  delay?: number;
}

const TONES: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  default: "text-[#e6e8ef]",
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
};

const GLOWS: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  default: "",
  ok: "before:bg-ok/50",
  warn: "before:bg-warn/50",
  bad: "before:bg-bad/50",
};

export default function KpiCard({ label, value, hint, tone = "default", delay = 0 }: KpiCardProps) {
  return (
    <div
      className={`pp-anim pp-glass pp-glass-hover group relative overflow-hidden rounded-2xl p-4 ${GLOWS[tone]}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-indigo-500/10 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
      />
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">{label}</p>
      <p
        className={`mt-2.5 font-mono text-2xl font-semibold tracking-tight transition-colors duration-300 ${TONES[tone]}`}
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
