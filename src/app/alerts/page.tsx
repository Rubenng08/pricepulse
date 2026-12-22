"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import NotificationStateBadge from "@/components/NotificationStateBadge";
import TypeBadge from "@/components/TypeBadge";
import type { AlertEventItem, Channel, NotifState } from "@/components/lib";
import { CHANNELS, fmtDateTime, ruleTypeLabel } from "@/components/lib";

interface EventWithMonitor extends AlertEventItem {
  monitor: { id: string; name: string; type: "PRICE" | "STOCK" | "CONTENT" } | null;
}

function Skeleton() {
  return (
    <div className="space-y-4" role="status" aria-live="polite" aria-label="Cargando alertas">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="pp-glass rounded-2xl p-6">
          <div className="pp-skeleton h-4 w-48" />
          <div className="pp-skeleton mt-3 h-3 w-72" />
        </div>
      ))}
    </div>
  );
}

export default function AlertsPage() {
  const [events, setEvents] = useState<EventWithMonitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [channel, setChannel] = useState<"all" | Channel>("all");
  const [state, setState] = useState<"all" | NotifState>("all");

  const load = useCallback(async () => {
    try {
      setError(null);
      const qs = new URLSearchParams();
      if (channel !== "all") qs.set("channel", channel);
      if (state !== "all") qs.set("state", state);
      const res = await fetch(`/api/alerts${qs.toString() ? `?${qs.toString()}` : ""}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Error ${res.status} al cargar las alertas`);
      const data = (await res.json()) as { events: EventWithMonitor[] };
      setEvents(data.events);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  }, [channel, state]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectCls =
    "pp-btn rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-sm text-[#e6e8ef] hover:border-indigo-500/50 focus:border-accent focus:outline-none";

  return (
    <div className="space-y-6">
      <div className="pp-anim flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">Notificaciones y eventos</p>
          <h1 className="mt-1 bg-gradient-to-r from-white to-indigo-200 bg-clip-text text-2xl font-bold tracking-tight text-transparent">
            Centro de alertas
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className={selectCls} value={channel} onChange={(e) => setChannel(e.target.value as "all" | Channel)} aria-label="Filtrar por canal">
            <option value="all">Canal: todos</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select className={selectCls} value={state} onChange={(e) => setState(e.target.value as "all" | NotifState)} aria-label="Filtrar por estado">
            <option value="all">Estado: todos</option>
            <option value="SENT">ENVIADA</option>
            <option value="SIMULATED">SIMULADA</option>
            <option value="FAILED">FALLIDA</option>
          </select>
        </div>
      </div>

      {loading ? (
        <Skeleton />
      ) : error ? (
        <div className="pp-pop rounded-2xl border border-bad/40 bg-bad/10 p-4 text-sm text-bad" role="alert">
          {error} —{" "}
          <button type="button" className="underline transition-colors hover:text-red-300" onClick={() => void load()}>
            Reintentar
          </button>
        </div>
      ) : events.length === 0 ? (
        <div className="pp-anim pp-glass rounded-2xl p-10 text-center text-sm text-muted">
          No hay alertas registradas con los filtros actuales.
        </div>
      ) : (
        <ul className="space-y-4">
          {events.map((ev, i) => (
            <li
              key={ev.id}
              className="pp-anim pp-glass pp-glass-hover rounded-2xl p-4 sm:p-6"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="flex flex-wrap items-center gap-2">
                {ev.monitor ? (
                  <Link href={`/monitors/${ev.monitor.id}`} className="font-medium transition-colors hover:text-indigo-300">
                    {ev.monitor.name}
                  </Link>
                ) : (
                  <span className="font-medium text-muted">Monitor eliminado</span>
                )}
                {ev.monitor ? <TypeBadge type={ev.monitor.type} /> : null}
                <span className="rounded-full border border-warn/40 bg-warn/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-warn">
                  {ruleTypeLabel(ev.ruleType)}
                </span>
                <span className="ml-auto text-xs text-muted">{fmtDateTime(ev.createdAt)}</span>
              </div>
              <p className="mt-3 text-sm">{ev.message}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {ev.notifications.map((n) => (
                  <span
                    key={n.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs"
                  >
                    <span className="font-mono text-muted">{n.channel}</span>
                    <NotificationStateBadge state={n.state} />
                    {n.recipient ? <span className="max-w-[160px] truncate text-muted" title={n.recipient}>{n.recipient}</span> : null}
                    {n.error ? <span className="text-bad" title={n.error}>!</span> : null}
                  </span>
                ))}
                {ev.notifications.length === 0 ? <span className="text-xs text-muted">Sin notificaciones</span> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
