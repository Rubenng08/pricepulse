"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AlertRuleType, Channel, MonitorType } from "@/components/lib";
import { CHANNELS, RULE_TYPE_OPTIONS, ruleTypeLabel } from "@/components/lib";

interface Issue {
  path: (string | number)[];
  message: string;
}

interface ExtractResult {
  ok: boolean;
  httpCode: number | null;
  responseTimeMs: number | null;
  currency?: string | null;
  extracted?: string | null;
  normalizedPrice?: number | null;
  stock?: { inStock: boolean | null } | null;
  hash?: string | null;
  error?: string | null;
}

const inputCls =
  "pp-btn w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-[#e6e8ef] placeholder:text-muted/60 hover:border-white/20 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50";
const labelCls = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.2em] text-muted";

const INTERVALS = [
  { value: 5, label: "5 min" },
  { value: 15, label: "15 min" },
  { value: 60, label: "1 hora" },
  { value: 1440, label: "24 horas" },
];

const TYPES: { value: MonitorType; label: string }[] = [
  { value: "PRICE", label: "Precio" },
  { value: "STOCK", label: "Stock" },
  { value: "CONTENT", label: "Cambio de contenido" },
];

export default function NewMonitorPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState<MonitorType>("PRICE");
  const [selector, setSelector] = useState("");
  const [intervalMin, setIntervalMin] = useState(15);
  const [ruleType, setRuleType] = useState<AlertRuleType>("PRICE_BELOW");
  const [threshold, setThreshold] = useState("");
  const [dropPercent, setDropPercent] = useState("");
  const [stockKeyword, setStockKeyword] = useState("");
  const [cooldownMinutes, setCooldownMinutes] = useState(60);
  const [channels, setChannels] = useState<Channel[]>(["MOCK"]);
  const [testing, setTesting] = useState(false);
  const [extract, setExtract] = useState<ExtractResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectorLabel =
    type === "CONTENT"
      ? "Ruta JSON (dot notation) u opcional"
      : type === "STOCK"
        ? "Selector CSS (opcional)"
        : "Selector CSS";

  const needsThreshold = ruleType === "PRICE_BELOW" || ruleType === "PRICE_ABOVE";
  const needsDrop = ruleType === "PRICE_DROP_PERCENT";
  const needsKeyword = ruleType === "IN_STOCK" || ruleType === "OUT_OF_STOCK";

  const toggleChannel = (ch: Channel) => {
    setChannels((prev) => (prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]));
  };

  const absolute = (u: string) => (u.startsWith("/") ? `${window.location.origin}${u}` : u);

  const fillDemo = (demo: "gpu" | "tickets" | "jobs") => {
    setExtract(null);
    setIssues([]);
    setSubmitError(null);
    if (demo === "gpu") {
      setName("GPU RTX 4070 — precio");
      setUrl("/api/mock-targets/gpu-price");
      setSelector("#product-price");
      setType("PRICE");
      setRuleType("PRICE_BELOW");
      setThreshold("520");
      setStockKeyword("");
      setDropPercent("");
    } else if (demo === "tickets") {
      setName("Entradas concierto — disponibilidad");
      setUrl("/api/mock-targets/concert-tickets");
      setSelector(".ticket-status");
      setType("STOCK");
      setRuleType("IN_STOCK");
      setStockKeyword("Comprar entradas");
      setThreshold("");
      setDropPercent("");
    } else {
      setName("Ofertas empleo junior — contenido");
      setUrl("/api/mock-targets/jobs-feed");
      setSelector("jobs");
      setType("CONTENT");
      setRuleType("CONTENT_CHANGED");
      setThreshold("");
      setDropPercent("");
      setStockKeyword("");
    }
  };

  const testExtract = async () => {
    setTesting(true);
    setExtract(null);
    try {
      const payload: { url: string; type: MonitorType; selector?: string } = {
        url: absolute(url),
        type,
      };
      if (selector.trim()) payload.selector = selector.trim();
      const res = await fetch("/api/monitors/test-extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as ExtractResult & { issues?: Issue[] };
      if (!res.ok) {
        setExtract({ ok: false, httpCode: null, responseTimeMs: null, error: data.error ?? `Error ${res.status}` });
      } else {
        setExtract(data);
      }
    } catch {
      setExtract({ ok: false, httpCode: null, responseTimeMs: null, error: "Fallo de red al probar la extracción" });
    } finally {
      setTesting(false);
    }
  };

  const buildRule = (): Record<string, unknown> | undefined => {
    const rule: Record<string, unknown> = {
      type: ruleType,
      cooldownMinutes,
      channels: channels.length ? channels : ["MOCK"],
    };
    if (needsThreshold && threshold.trim()) rule.threshold = Number(threshold);
    if (needsDrop && dropPercent.trim()) rule.dropPercent = Number(dropPercent);
    if (needsKeyword && stockKeyword.trim()) rule.stockKeyword = stockKeyword.trim();
    return rule;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setIssues([]);
    setSubmitError(null);
    try {
      const payload: Record<string, unknown> = {
        name,
        url: absolute(url),
        type,
        intervalMin,
        rule: buildRule(),
      };
      if (selector.trim()) payload.selector = selector.trim();
      const res = await fetch("/api/monitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 422) {
        const data = (await res.json()) as { issues?: Issue[] };
        setIssues(data.issues ?? []);
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setSubmitError(data?.error ?? `Error ${res.status}`);
        return;
      }
      const data = (await res.json()) as { monitor?: { id: string } };
      if (data.monitor?.id) {
        router.push(`/monitors/${data.monitor.id}`);
      } else {
        router.push("/");
      }
    } catch {
      setSubmitError("Fallo de red al crear el monitor");
    } finally {
      setSubmitting(false);
    }
  };

  const demoBtn =
    "pp-btn rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-muted hover:border-indigo-500/50 hover:bg-indigo-500/10 hover:text-[#e6e8ef]";

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-6">
      <div className="pp-anim flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">Asistente de creación</p>
          <h1 className="mt-1 bg-gradient-to-r from-white to-indigo-200 bg-clip-text text-2xl font-bold tracking-tight text-transparent">
            Nuevo monitor
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => fillDemo("gpu")} className={demoBtn}>
            Demo GPU
          </button>
          <button type="button" onClick={() => fillDemo("tickets")} className={demoBtn}>
            Demo Entradas
          </button>
          <button type="button" onClick={() => fillDemo("jobs")} className={demoBtn}>
            Demo Empleo
          </button>
        </div>
      </div>

      <section className="pp-anim pp-glass rounded-2xl p-4 sm:p-6" style={{ animationDelay: "60ms" }}>
        <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">
          <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 pp-dot-warn" aria-hidden />
          Objetivo
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="name">Nombre</label>
            <input id="name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. GPU RTX 4070 en TiendaX" required />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="url">URL</label>
            <input id="url" className={`${inputCls} font-mono`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… o /api/mock-targets/gpu-price" required />
          </div>
          <div>
            <label className={labelCls} htmlFor="type">Tipo</label>
            <select id="type" className={inputCls} value={type} onChange={(e) => setType(e.target.value as MonitorType)}>
              {TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="interval">Intervalo</label>
            <select id="interval" className={inputCls} value={intervalMin} onChange={(e) => setIntervalMin(Number(e.target.value))}>
              {INTERVALS.map((i) => (
                <option key={i.value} value={i.value}>{i.label}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="selector">{selectorLabel}</label>
            <input
              id="selector"
              className={`${inputCls} font-mono`}
              value={selector}
              onChange={(e) => setSelector(e.target.value)}
              placeholder={type === "CONTENT" ? "Ruta JSON: jobs.0.title (opcional)" : "#product-price"}
            />
          </div>
        </div>
      </section>

      <section className="pp-anim pp-glass rounded-2xl p-4 sm:p-6" style={{ animationDelay: "120ms" }}>
        <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">
          <span className="h-1.5 w-1.5 rounded-full bg-violet-400 pp-dot-warn" aria-hidden />
          Regla de alerta
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="ruleType">Tipo de regla</label>
            <select id="ruleType" className={inputCls} value={ruleType} onChange={(e) => setRuleType(e.target.value as AlertRuleType)}>
              {RULE_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>{ruleTypeLabel(t)}</option>
              ))}
            </select>
          </div>
          {needsThreshold ? (
            <div>
              <label className={labelCls} htmlFor="threshold">Umbral (€)</label>
              <input id="threshold" type="number" step="0.01" className={inputCls} value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder="520" />
            </div>
          ) : null}
          {needsDrop ? (
            <div>
              <label className={labelCls} htmlFor="drop">Bajada mínima (%)</label>
              <input id="drop" type="number" step="0.1" min="0.1" max="100" className={inputCls} value={dropPercent} onChange={(e) => setDropPercent(e.target.value)} placeholder="10" />
            </div>
          ) : null}
          {needsKeyword ? (
            <div>
              <label className={labelCls} htmlFor="keyword">Palabra clave de stock</label>
              <input id="keyword" className={inputCls} value={stockKeyword} onChange={(e) => setStockKeyword(e.target.value)} placeholder="Comprar entradas" />
            </div>
          ) : null}
          <div>
            <label className={labelCls} htmlFor="cooldown">Enfriamiento (min)</label>
            <input id="cooldown" type="number" min="0" max="10080" className={inputCls} value={cooldownMinutes} onChange={(e) => setCooldownMinutes(Number(e.target.value) || 0)} />
          </div>
          <div className="sm:col-span-2">
            <span className={labelCls}>Canales de notificación</span>
            <div className="flex flex-wrap gap-2">
              {CHANNELS.map((ch) => (
                <label
                  key={ch}
                  className={`pp-btn inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-sm ${
                    channels.includes(ch)
                      ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.2)]"
                      : "border-white/10 bg-white/[0.04] text-muted hover:border-indigo-500/40"
                  }`}
                >
                  <input type="checkbox" className="accent-[#6366f1]" checked={channels.includes(ch)} onChange={() => toggleChannel(ch)} />
                  {ch}
                </label>
              ))}
            </div>
          </div>
        </div>
      </section>

      {issues.length > 0 ? (
        <div className="pp-pop rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn" role="alert">
          <p className="font-semibold">Errores de validación:</p>
          <ul className="mt-2 list-inside list-disc space-y-1">
            {issues.map((iss, i) => (
              <li key={i}>
                <span className="font-mono">{iss.path.join(".") || "(raíz)"}</span>: {iss.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {submitError ? (
        <div className="pp-pop rounded-2xl border border-bad/40 bg-bad/10 p-4 text-sm text-bad" role="alert">{submitError}</div>
      ) : null}

      <div className="pp-anim flex flex-wrap items-center gap-3" style={{ animationDelay: "180ms" }}>
        <button
          type="button"
          className="pp-btn rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-sm hover:border-indigo-500/50 hover:bg-indigo-500/10 disabled:opacity-50"
          onClick={testExtract}
          disabled={testing || !url.trim()}
        >
          {testing ? "Probando…" : "Probar extracción"}
        </button>
        <button
          type="submit"
          className="pp-btn pp-btn-primary rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={submitting}
        >
          {submitting ? "Creando…" : "Crear monitor"}
        </button>
      </div>

      {extract ? (
        <section className="pp-pop pp-glass rounded-2xl p-4 sm:p-6" aria-live="polite">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">Resultado de la prueba</h2>
          {extract.ok ? (
            <dl className="grid grid-cols-2 gap-3 font-mono text-sm sm:grid-cols-3">
              <div><dt className="text-[10px] uppercase tracking-[0.2em] text-muted">HTTP</dt><dd>{extract.httpCode ?? "—"}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.2em] text-muted">Latencia</dt><dd>{extract.responseTimeMs != null ? `${extract.responseTimeMs} ms` : "—"}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.2em] text-muted">Extraído</dt><dd className="break-all">{extract.extracted ?? "—"}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.2em] text-muted">Precio normalizado</dt><dd>{extract.normalizedPrice != null ? `${extract.normalizedPrice} ${extract.currency ?? ""}` : "—"}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.2em] text-muted">Stock</dt><dd>{extract.stock ? (extract.stock.inStock ? "En stock" : "Agotado") : "—"}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.2em] text-muted">Hash</dt><dd className="break-all">{extract.hash ? extract.hash.slice(0, 16) : "—"}</dd></div>
            </dl>
          ) : (
            <p className="text-sm text-bad">{extract.error ?? "La extracción no devolvió ningún valor."}</p>
          )}
        </section>
      ) : null}
    </form>
  );
}
