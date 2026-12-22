"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import PriceChart from "@/components/PriceChart";
import StatusBadge from "@/components/StatusBadge";
import TypeBadge from "@/components/TypeBadge";
import NotificationStateBadge from "@/components/NotificationStateBadge";
import type { AlertEventItem, CheckResultItem, MonitorDetail } from "@/components/lib";
import { fmtDateTime, fmtEuro, fmtInterval, fmtRelTime, ruleTypeLabel } from "@/components/lib";

function StatBox({ label, value, delay }: { label: string; value: string; delay: number }) {
  return (
    <div className="pp-anim pp-glass pp-glass-hover rounded-2xl p-4" style={{ animationDelay: `${delay}ms` }}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">{label}</p>
      <p className="mt-2 font-mono text-lg font-semibold" style={{ fontVariantNumeric: "tabular-nums" }}>
        {value}
      </p>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-6" role="status" aria-live="polite" aria-label="Cargando monitor">
      <div className="pp-glass rounded-2xl p-6">
        <div className="pp-skeleton h-7 w-64" />
        <div className="pp-skeleton mt-3 h-4 w-48" />
      </div>
      <div className="pp-glass rounded-2xl p-6">
        <div className="pp-skeleton h-64 w-full" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="pp-glass rounded-2xl p-4">
            <div className="pp-skeleton h-3 w-16" />
            <div className="pp-skeleton mt-3 h-6 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function MonitorDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [monitor, setMonitor] = useState<MonitorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"checks" | "alerts">("checks");

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      const res = await fetch(`/api/monitors/${id}`, { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Error ${res.status}`);
      }
      const data = (await res.json()) as { monitor: MonitorDetail };
      setMonitor(data.monitor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const runCheck = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await fetch(`/api/monitors/${id}/check`, { method: "POST" });
      await load();
    } finally {
      setBusy(false);
    }
  };

  const togglePause = async () => {
    if (!monitor) return;
    setBusy(true);
    try {
      await fetch(`/api/monitors/${monitor.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPaused: !monitor.isPaused }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  };

  const stats = useMemo(() => {
    const success = monitor?.checkResults.filter((r) => r.state === "SUCCESS") ?? [];
    const values = success.map((r) => r.value).filter((v): v is number => v != null);
    const total = monitor?.checkResults.length ?? 0;
    const lastChange = success.find((r, i) => i > 0 && success[i - 1].value !== r.value);
    return {
      min: values.length ? Math.min(...values) : null,
      max: values.length ? Math.max(...values) : null,
      avg: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
      lastChangeAt: lastChange?.createdAt ?? null,
      availabilityPct: total ? (success.length / total) * 100 : 100,
    };
  }, [monitor]);

  if (loading) return <Skeleton />;
  if (error || !monitor) {
    return (
      <div className="pp-pop rounded-2xl border border-bad/40 bg-bad/10 p-4 text-sm text-bad" role="alert">
        {error ?? "Monitor no encontrado"} —{" "}
        <button type="button" className="underline transition-colors hover:text-red-300" onClick={() => void load()}>
          Reintentar
        </button>
      </div>
    );
  }

  const rule = monitor.alertRule;
  const threshold = rule && (rule.type === "PRICE_BELOW" || rule.type === "PRICE_ABOVE") ? rule.threshold : null;
  const isPrice = monitor.type === "PRICE";
  const statFmt = (v: number | null) => (v == null ? "—" : isPrice ? fmtEuro(v) : v.toFixed(2));

  const tabBtn = (active: boolean) =>
    `pp-btn relative rounded-lg px-3 py-1.5 text-sm ${
      active ? "bg-indigo-500/15 text-indigo-200" : "text-muted hover:text-[#e6e8ef]"
    }`;

  const btn =
    "pp-btn rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm hover:border-indigo-500/50 hover:bg-indigo-500/10 disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <div className="space-y-6">
      <header className="pp-anim pp-glass rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="bg-gradient-to-r from-white to-indigo-200 bg-clip-text text-xl font-bold tracking-tight text-transparent sm:text-2xl">
              {monitor.name}
            </h1>
            <a
              href={monitor.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 block max-w-full truncate font-mono text-xs text-muted underline decoration-white/15 transition-colors hover:text-indigo-300"
            >
              {monitor.url}
            </a>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <TypeBadge type={monitor.type} />
              <StatusBadge status={monitor.status} />
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-xs text-muted">
                Cada {fmtInterval(monitor.intervalMin)}
              </span>
              <span className="text-xs text-muted">Última comprobación: {fmtRelTime(monitor.lastCheckedAt)}</span>
            </div>
            {rule ? (
              <p className="mt-2 text-xs text-muted">
                Regla: {ruleTypeLabel(rule.type)}
                {rule.threshold != null ? ` ${rule.threshold} €` : ""}
                {rule.dropPercent != null ? ` ${rule.dropPercent}%` : ""}
                {rule.stockKeyword ? ` «${rule.stockKeyword}»` : ""}
                {` · cooldown ${rule.cooldownMinutes} min`}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btn} onClick={runCheck} disabled={busy}>
              Comprobar ahora
            </button>
            <button type="button" className={btn} onClick={togglePause} disabled={busy}>
              {monitor.isPaused ? "Reanudar" : "Pausar"}
            </button>
          </div>
        </div>
      </header>

      <section
        aria-label="Gráfica histórica"
        className="pp-anim pp-glass rounded-2xl p-4 sm:p-6"
        style={{ animationDelay: "80ms" }}
      >
        <PriceChart checkResults={monitor.checkResults} type={monitor.type} threshold={threshold} />
      </section>

      <section
        aria-label="Estadísticas"
        className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5"
      >
        <StatBox delay={140} label="Mínimo" value={statFmt(stats.min)} />
        <StatBox delay={180} label="Máximo" value={statFmt(stats.max)} />
        <StatBox delay={220} label="Medio" value={statFmt(stats.avg)} />
        <StatBox delay={260} label="Último cambio" value={fmtRelTime(stats.lastChangeAt)} />
        <StatBox delay={300} label="Disponibilidad" value={`${stats.availabilityPct.toFixed(1)}%`} />
      </section>

      <section
        aria-label="Detalle"
        className="pp-anim pp-glass overflow-hidden rounded-2xl"
        style={{ animationDelay: "320ms" }}
      >
        <div className="flex gap-1 border-b border-white/[0.07] bg-white/[0.02] p-2">
          <button type="button" className={tabBtn(tab === "checks")} onClick={() => setTab("checks")}>
            Historial de comprobaciones
            {tab === "checks" ? (
              <span className="pp-tab-underline absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" aria-hidden />
            ) : null}
          </button>
          <button type="button" className={tabBtn(tab === "alerts")} onClick={() => setTab("alerts")}>
            Alertas
            {tab === "alerts" ? (
              <span className="pp-tab-underline absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" aria-hidden />
            ) : null}
          </button>
        </div>

        {tab === "checks" ? (
          <div key="checks" className="pp-pop max-h-96 overflow-y-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="sticky top-0 bg-[#101218]/95 backdrop-blur">
                <tr className="border-b border-white/[0.07] text-left text-[10px] uppercase tracking-[0.2em] text-muted">
                  <th className="px-4 py-2.5 font-semibold">Fecha</th>
                  <th className="px-4 py-2.5 font-semibold">Valor</th>
                  <th className="px-4 py-2.5 font-semibold">HTTP</th>
                  <th className="px-4 py-2.5 font-semibold">Latencia</th>
                  <th className="px-4 py-2.5 font-semibold">Error</th>
                </tr>
              </thead>
              <tbody>
                {monitor.checkResults.map((r: CheckResultItem) => (
                  <tr key={r.id} className="pp-row border-b border-white/[0.05] last:border-0">
                    <td className="px-4 py-2.5 text-muted">{fmtDateTime(r.createdAt)}</td>
                    <td className="px-4 py-2.5 font-mono" style={{ fontVariantNumeric: "tabular-nums" }}>
                      {r.state === "FAILED"
                        ? "FALLO"
                        : monitor.type === "STOCK"
                          ? r.inStock == null
                            ? "—"
                            : r.inStock
                              ? "En stock"
                              : "Agotado"
                          : r.value != null
                            ? fmtEuro(r.value)
                            : r.hash
                              ? r.hash.slice(0, 8)
                              : "—"}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{r.httpCode ?? "—"}</td>
                    <td className="px-4 py-2.5 font-mono">{r.responseTimeMs != null ? `${r.responseTimeMs} ms` : "—"}</td>
                    <td className="max-w-[220px] truncate px-4 py-2.5 text-bad" title={r.error ?? undefined}>
                      {r.error ?? "—"}
                    </td>
                  </tr>
                ))}
                {monitor.checkResults.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted">
                      Sin comprobaciones todavía.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        ) : (
          <div key="alerts" className="pp-pop max-h-96 divide-y divide-white/[0.05] overflow-y-auto">
            {monitor.alertEvents.map((ev: AlertEventItem) => (
              <article key={ev.id} className="p-4 transition-colors hover:bg-white/[0.02]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-warn/40 bg-warn/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-warn">
                    {ruleTypeLabel(ev.ruleType)}
                  </span>
                  <span className="text-xs text-muted">{fmtDateTime(ev.createdAt)}</span>
                </div>
                <p className="mt-2 text-sm">{ev.message}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {ev.notifications.map((n) => (
                    <span
                      key={n.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs"
                    >
                      <span className="font-mono text-muted">{n.channel}</span>
                      <NotificationStateBadge state={n.state} />
                    </span>
                  ))}
                  {ev.notifications.length === 0 ? <span className="text-xs text-muted">Sin notificaciones</span> : null}
                </div>
              </article>
            ))}
            {monitor.alertEvents.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">Sin alertas registradas.</p>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
