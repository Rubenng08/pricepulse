"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CheckResultItem, MonitorType } from "./lib";
import { fmtDateTime } from "./lib";

type Range = "24h" | "7d" | "30d" | "all";

const RANGES: { key: Range; label: string; hours: number | null }[] = [
  { key: "24h", label: "24h", hours: 24 },
  { key: "7d", label: "7d", hours: 24 * 7 },
  { key: "30d", label: "30d", hours: 24 * 30 },
  { key: "all", label: "Todo", hours: null },
];

interface PriceChartProps {
  checkResults: CheckResultItem[];
  type: MonitorType;
  threshold: number | null;
}

interface ChartPoint {
  ts: number;
  label: string;
  value?: number | null;
  stock?: number;
  latency?: number | null;
}

interface TooltipEntry {
  name?: string;
  value?: number | string | null;
}

function GlassTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  formatter?: (v: number | string | null | undefined) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="pp-pop rounded-xl border border-white/10 bg-[#0d0f16]/95 px-3 py-2 text-xs shadow-[0_8px_30px_rgb(0,0,0,0.45)] backdrop-blur-xl"
      style={{ color: "#e6e8ef" }}
    >
      <p className="mb-1 text-muted">{fmtDateTime(new Date(Number(label)).toISOString())}</p>
      {payload.map((p, i) => (
        <p key={i} className="font-mono text-indigo-300">
          {formatter ? formatter(p.value) : String(p.value ?? "—")}
        </p>
      ))}
    </div>
  );
}

export default function PriceChart({ checkResults, type, threshold }: PriceChartProps) {
  const [range, setRange] = useState<Range>("7d");

  const data: ChartPoint[] = useMemo(() => {
    const sel = RANGES.find((r) => r.key === range);
    const cutoff = sel?.hours ? Date.now() - sel.hours * 3_600_000 : null;
    const filtered = checkResults
      .filter((r) => (cutoff ? new Date(r.createdAt).getTime() >= cutoff : true))
      .slice()
      .reverse(); // ascending
    if (type === "STOCK") {
      return filtered.map((r) => ({
        ts: new Date(r.createdAt).getTime(),
        label: fmtDateTime(r.createdAt),
        stock: r.inStock ? 1 : 0,
      }));
    }
    if (type === "CONTENT") {
      return filtered.map((r) => ({
        ts: new Date(r.createdAt).getTime(),
        label: fmtDateTime(r.createdAt),
        latency: r.responseTimeMs,
      }));
    }
    return filtered
      .filter((r) => r.state === "SUCCESS" && r.value != null)
      .map((r) => ({
        ts: new Date(r.createdAt).getTime(),
        label: fmtDateTime(r.createdAt),
        value: r.value,
        latency: r.responseTimeMs,
      }));
  }, [checkResults, range, type]);

  const axisFmt = (ts: number) =>
    new Date(ts).toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

  const btn = (active: boolean) =>
    `pp-btn rounded-lg border px-2.5 py-1 text-xs ${
      active
        ? "border-indigo-500/60 bg-indigo-500/20 text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.25)]"
        : "border-white/10 bg-white/[0.04] text-muted hover:border-indigo-500/40 hover:text-[#e6e8ef]"
    }`;

  const axisTick = { fill: "#8b93a7", fontSize: 11 };
  const gridStroke = "rgba(255,255,255,0.06)";
  const axisStroke = "rgba(255,255,255,0.12)";

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {RANGES.map((r) => (
          <button key={r.key} type="button" className={btn(range === r.key)} onClick={() => setRange(r.key)}>
            {r.label}
          </button>
        ))}
      </div>
      <div className="h-72 w-full">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-white/10 text-sm text-muted">
            Sin datos de comprobaciones en este rango
          </div>
        ) : type === "STOCK" ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="ts" tickFormatter={axisFmt} tick={axisTick} stroke={axisStroke} minTickGap={40} />
              <YAxis
                domain={[0, 1]}
                ticks={[0, 1]}
                tickFormatter={(v: number) => (v === 1 ? "En stock" : "Agotado")}
                tick={axisTick}
                stroke={axisStroke}
                width={80}
              />
              <Tooltip
                content={<GlassTooltip formatter={(v) => (Number(v) === 1 ? "En stock" : "Agotado")} />}
              />
              <Line
                dataKey="stock"
                stroke="#22c55e"
                strokeWidth={2}
                strokeLinecap="round"
                dot={false}
                type="stepAfter"
                style={{ filter: "drop-shadow(0 0 6px rgba(34,197,94,0.4))" }}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : type === "CONTENT" ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="ppLatencyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="ts" tickFormatter={axisFmt} tick={axisTick} stroke={axisStroke} minTickGap={40} />
              <YAxis tick={axisTick} stroke={axisStroke} width={50} />
              <Tooltip content={<GlassTooltip formatter={(v) => `${Number(v)} ms · Latencia`} />} />
              <Area
                dataKey="latency"
                stroke="#818cf8"
                fill="url(#ppLatencyGrad)"
                strokeWidth={2}
                strokeLinecap="round"
                style={{ filter: "drop-shadow(0 0 6px rgba(99,102,241,0.35))" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="ppPriceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
                  <stop offset="55%" stopColor="#8b5cf6" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="ts" tickFormatter={axisFmt} tick={axisTick} stroke={axisStroke} minTickGap={40} />
              <YAxis
                domain={["auto", "auto"]}
                tick={axisTick}
                stroke={axisStroke}
                width={60}
                tickFormatter={(v: number) => v.toFixed(0)}
              />
              <Tooltip content={<GlassTooltip formatter={(v) => `${Number(v).toFixed(2)} € · Precio`} />} />
              {threshold != null ? (
                <ReferenceLine
                  y={threshold}
                  stroke="#eab308"
                  strokeDasharray="5 5"
                  label={{
                    value: `Umbral ${threshold} €`,
                    fill: "#eab308",
                    fontSize: 11,
                    position: "insideTopRight",
                    // chip background is faked via a bordered wrapper below
                  }}
                />
              ) : null}
              <Area
                dataKey="value"
                stroke="#818cf8"
                fill="url(#ppPriceGrad)"
                strokeWidth={2.25}
                strokeLinecap="round"
                style={{ filter: "drop-shadow(0 0 8px rgba(99,102,241,0.35))" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      {threshold != null && type === "PRICE" ? (
        <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-warn/40 bg-warn/10 px-3 py-1 text-xs font-medium text-warn">
          <span className="h-1.5 w-1.5 rounded-full bg-warn pp-dot-warn" aria-hidden />
          Umbral configurado: <span className="font-mono">{threshold} €</span>
        </div>
      ) : null}
    </div>
  );
}
