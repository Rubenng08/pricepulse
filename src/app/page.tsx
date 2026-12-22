"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import KpiCard from "@/components/KpiCard";
import Sparkline from "@/components/Sparkline";
import StatusBadge from "@/components/StatusBadge";
import TypeBadge from "@/components/TypeBadge";
import MonitorActions from "@/components/MonitorActions";
import type { MonitorListItem, MonitorStatus, MonitorType, StatsResponse } from "@/components/lib";
import { fmtEuro, fmtInterval, fmtRelTime } from "@/components/lib";

const TYPE_FILTERS: { value: "all" | MonitorType; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "PRICE", label: "Precio" },
  { value: "STOCK", label: "Stock" },
  { value: "CONTENT", label: "Contenido" },
];

const STATUS_FILTERS: { value: "all" | MonitorStatus; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "OK", label: "OK" },
  { value: "ALERT", label: "Alerta" },
  { value: "ERROR", label: "Error" },
  { value: "PAUSED", label: "Pausado" },
];

function Variation({ pct, type }: { pct: number | null; type: MonitorType }) {
  if (pct == null) return <span className="text-muted">—</span>;
  const sign = pct > 0 ? "+" : "";
  // For prices, a drop (negative) is good = green; a rise is bad = red.
  const cls = pct === 0 ? "text-muted" : pct < 0 ? "text-ok" : "text-bad";
  if (type !== "PRICE") return <span className={cls}>{`${sign}${pct.toFixed(2)}%`}</span>;
  return <span className={cls}>{`${sign}${pct.toFixed(2)}%`}</span>;
}

function lastValueLabel(m: MonitorListItem): string {
  if (m.type === "STOCK") {
    if (m.lastStockState === null) return "—";
    return m.lastStockState ? "En stock" : "Agotado";
  }
  if (m.type === "CONTENT") {
    return "Contenido registrado";
  }
  return fmtEuro(m.lastValue);
}

function Skeletons() {
  return (
    <div className="space-y-6" role="status" aria-live="polite" aria-label="Cargando panel">
      <div className="pp-skeleton h-8 w-40" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="pp-glass rounded-2xl p-4">
            <div className="pp-skeleton h-3 w-20" />
            <div className="pp-skeleton mt-3 h-7 w-16" />
          </div>
        ))}
      </div>
      <div className="pp-glass rounded-2xl p-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 py-3">
            <div className="pp-skeleton h-4 w-40" />
            <div className="pp-skeleton h-4 w-24" />
            <div className="pp-skeleton ml-auto h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const [monitors, setMonitors] = useState<MonitorListItem[]>([]);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | MonitorType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | MonitorStatus>("all");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      setError(null);
      const [mRes, sRes] = await Promise.all([
        fetch("/api/monitors", { cache: "no-store" }),
        fetch("/api/stats", { cache: "no-store" }),
      ]);
      if (!mRes.ok || !sRes.ok) throw new Error("Error al cargar los datos");
      const mData = (await mRes.json()) as { monitors: MonitorListItem[] };
      const sData = (await sRes.json()) as StatsResponse;
      setMonitors(mData.monitors);
      setStats(sData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monitors.filter((m) => {
      if (typeFilter !== "all" && m.type !== typeFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (q && !m.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [monitors, typeFilter, statusFilter, search]);

  if (loading) return <Skeletons />;

  if (error) {
    return (
      <div className="pp-pop rounded-2xl border border-bad/40 bg-bad/10 p-4 text-sm text-bad" role="alert">
        {error} —{" "}
        <button type="button" className="underline transition-colors hover:text-red-300" onClick={() => void load()}>
          Reintentar
        </button>
      </div>
    );
  }

  const selectCls =
    "pp-btn rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-sm text-[#e6e8ef] transition-colors hover:border-indigo-500/50 focus:border-accent focus:outline-none";

  return (
    <div className="space-y-6">
      <div className="pp-anim flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">Panel de control</p>
          <h1 className="mt-1 bg-gradient-to-r from-white via-white to-indigo-200 bg-clip-text text-2xl font-bold tracking-tight text-transparent">
            Overview
          </h1>
        </div>
        <Link
          href="/monitors/new"
          className="pp-btn pp-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white"
        >
          Nuevo monitor
        </Link>
      </div>

      <section aria-label="Métricas globales" className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <KpiCard delay={0} label="Monitores activos" value={stats?.activeMonitors ?? "—"} tone="ok" />
        <KpiCard delay={60} label="Pausados" value={stats?.pausedMonitors ?? "—"} />
        <KpiCard delay={120} label="Comprobaciones 24h" value={stats?.checks24h ?? "—"} />
        <KpiCard delay={180} label="Alertas disparadas" value={stats?.alertsTotal ?? "—"} tone="warn" />
        <KpiCard
          delay={240}
          label="Uptime %"
          value={stats ? `${stats.uptimePct}%` : "—"}
          tone={(stats?.uptimePct ?? 100) >= 95 ? "ok" : "warn"}
        />
        <KpiCard delay={300} label="Latencia media" value={stats ? `${stats.avgLatencyMs} ms` : "—"} />
      </section>

      <section aria-label="Filtros" className="pp-anim flex flex-wrap items-center gap-2" style={{ animationDelay: "320ms" }}>
        <select className={selectCls} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as "all" | MonitorType)} aria-label="Filtrar por tipo">
          {TYPE_FILTERS.map((t) => (
            <option key={t.value} value={t.value}>
              Tipo: {t.label}
            </option>
          ))}
        </select>
        <select className={selectCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "all" | MonitorStatus)} aria-label="Filtrar por estado">
          {STATUS_FILTERS.map((s) => (
            <option key={s.value} value={s.value}>
              Estado: {s.label}
            </option>
          ))}
        </select>
        <input
          type="search"
          className={`${selectCls} min-w-[200px] flex-1 sm:max-w-xs`}
          placeholder="Buscar por nombre…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Buscar monitor por nombre"
        />
      </section>

      <section
        aria-label="Lista de monitores"
        className="pp-anim pp-glass overflow-hidden rounded-2xl"
        style={{ animationDelay: "380ms" }}
      >
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">No hay monitores que coincidan con los filtros.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.02] text-left text-[10px] uppercase tracking-[0.2em] text-muted">
                  <th className="px-4 py-3 font-semibold">Nombre</th>
                  <th className="px-4 py-3 font-semibold">Tipo</th>
                  <th className="px-4 py-3 font-semibold">Estado</th>
                  <th className="px-4 py-3 font-semibold">Último valor</th>
                  <th className="px-4 py-3 font-semibold">Variación</th>
                  <th className="px-4 py-3 font-semibold">Tendencia</th>
                  <th className="px-4 py-3 font-semibold">Intervalo</th>
                  <th className="px-4 py-3 font-semibold">Última comprobación</th>
                  <th className="px-4 py-3 font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m, i) => (
                  <tr
                    key={m.id}
                    className="pp-row pp-anim border-b border-white/[0.05] last:border-0"
                    style={{ animationDelay: `${420 + i * 45}ms` }}
                  >
                    <td className="px-4 py-3">
                      <Link href={`/monitors/${m.id}`} className="font-medium text-[#e6e8ef] transition-colors hover:text-indigo-300">
                        {m.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <TypeBadge type={m.type} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.status} />
                    </td>
                    <td className="px-4 py-3 font-mono" style={{ fontVariantNumeric: "tabular-nums" }}>
                      {lastValueLabel(m)}
                    </td>
                    <td className="px-4 py-3 font-mono" style={{ fontVariantNumeric: "tabular-nums" }}>
                      <Variation pct={m.variationPct} type={m.type} />
                    </td>
                    <td className="px-4 py-3">
                      <Sparkline points={m.sparkline.map((p) => p.value)} />
                    </td>
                    <td className="px-4 py-3 text-muted">{fmtInterval(m.intervalMin)}</td>
                    <td className="px-4 py-3 text-muted">{fmtRelTime(m.lastCheckedAt)}</td>
                    <td className="px-4 py-3">
                      <MonitorActions monitor={m} onChanged={() => void load()} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
