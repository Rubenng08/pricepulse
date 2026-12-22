"use client";

import { useCallback, useEffect, useState } from "react";
import type { Channel, ChannelsResponse, NotifState, WebhookTargetItem } from "@/components/lib";
import { CHANNELS } from "@/components/lib";

const inputCls =
  "pp-btn w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-[#e6e8ef] placeholder:text-muted/60 hover:border-white/20 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50";
const labelCls = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.2em] text-muted";

interface TelegramForm {
  botToken: string;
  chatId: string;
}
interface DiscordForm {
  webhookUrl: string;
}
interface EmailForm {
  host: string;
  port: string;
  user: string;
  pass: string;
  from: string;
  to: string;
}

const CHANNEL_LABELS: Record<Channel, string> = {
  TELEGRAM: "Telegram",
  DISCORD: "Discord",
  EMAIL: "Email",
  MOCK: "Mock (simulado)",
};

const SOURCE_LABELS: Record<string, string> = {
  env: "variables de entorno",
  db: "base de datos",
  none: "sin configurar",
  always: "siempre activo",
};

function Skeleton() {
  return (
    <div className="space-y-6" role="status" aria-live="polite" aria-label="Cargando ajustes">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="pp-glass rounded-2xl p-6">
          <div className="pp-skeleton h-5 w-40" />
          <div className="pp-skeleton mt-4 h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const [data, setData] = useState<ChannelsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [telegram, setTelegram] = useState<TelegramForm>({ botToken: "", chatId: "" });
  const [discord, setDiscord] = useState<DiscordForm>({ webhookUrl: "" });
  const [email, setEmail] = useState<EmailForm>({ host: "", port: "587", user: "", pass: "", from: "", to: "" });
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [testState, setTestState] = useState<Partial<Record<Channel, NotifState | "ERROR">>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/settings/channels", { cache: "no-store" });
      if (!res.ok) throw new Error(`Error ${res.status} al cargar los ajustes`);
      const body = (await res.json()) as ChannelsResponse;
      setData(body);
      const byChannel = (ch: Channel): WebhookTargetItem | undefined => body.targets.find((t) => t.channel === ch);
      const tg = byChannel("TELEGRAM");
      if (tg) {
        try {
          const cfg = JSON.parse(tg.config) as Partial<TelegramForm>;
          setTelegram({ botToken: cfg.botToken ?? "", chatId: cfg.chatId ?? "" });
        } catch {}
      }
      const dc = byChannel("DISCORD");
      if (dc) {
        try {
          const cfg = JSON.parse(dc.config) as Partial<DiscordForm>;
          setDiscord({ webhookUrl: cfg.webhookUrl ?? "" });
        } catch {}
      }
      const em = byChannel("EMAIL");
      if (em) {
        try {
          const cfg = JSON.parse(em.config) as Partial<EmailForm>;
          setEmail({
            host: cfg.host ?? "",
            port: cfg.port != null ? String(cfg.port) : "587",
            user: cfg.user ?? "",
            pass: cfg.pass ?? "",
            from: cfg.from ?? "",
            to: cfg.to ?? "",
          });
        } catch {}
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const statusOf = (ch: Channel) => data?.channels.find((c) => c.channel === ch);

  const save = async (ch: Channel) => {
    setBusy(`save-${ch}`);
    setSaved((p) => ({ ...p, [ch]: "" }));
    try {
      const config =
        ch === "TELEGRAM"
          ? telegram
          : ch === "DISCORD"
            ? discord
            : { ...email, port: Number(email.port) || 587 };
      const res = await fetch("/api/settings/channels", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: ch, config }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string; issues?: { message: string }[] } | null;
      if (!res.ok) {
        setSaved((p) => ({ ...p, [ch]: body?.issues?.[0]?.message ?? body?.error ?? "Error al guardar" }));
        return;
      }
      setSaved((p) => ({ ...p, [ch]: "Guardado correctamente" }));
      await load();
    } finally {
      setBusy(null);
    }
  };

  const test = async (ch: Channel) => {
    setBusy(`test-${ch}`);
    try {
      const res = await fetch("/api/settings/channels/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: ch }),
      });
      const body = (await res.json().catch(() => null)) as { result?: { state?: NotifState } } | null;
      const st = body?.result?.state;
      setTestState((p) => ({ ...p, [ch]: st ?? "ERROR" }));
    } catch {
      setTestState((p) => ({ ...p, [ch]: "ERROR" }));
    } finally {
      setBusy(null);
    }
  };

  const badgeFor = (st: NotifState | "ERROR") => {
    if (st === "SENT") return <span className="pp-pop rounded-full border border-ok/40 bg-ok/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-ok">ENVIADA</span>;
    if (st === "SIMULATED") return <span className="pp-pop rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-sky-400">SIMULADA</span>;
    if (st === "FAILED") return <span className="pp-pop rounded-full border border-bad/40 bg-bad/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-bad">FALLIDA</span>;
    return <span className="pp-pop rounded-full border border-bad/40 bg-bad/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-bad">ERROR</span>;
  };

  if (loading) return <Skeleton />;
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

  const btn =
    "pp-btn rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm hover:border-indigo-500/50 hover:bg-indigo-500/10 disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="pp-anim">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">Configuración</p>
        <h1 className="mt-1 bg-gradient-to-r from-white to-indigo-200 bg-clip-text text-2xl font-bold tracking-tight text-transparent">
          Ajustes — Canales de notificación
        </h1>
      </div>

      {CHANNELS.map((ch, i) => {
        const st = statusOf(ch);
        const configured = st?.configured ?? false;
        const source = st?.source ?? "none";
        return (
          <section
            key={ch}
            className="pp-anim pp-glass pp-glass-hover rounded-2xl p-4 sm:p-6"
            style={{ animationDelay: `${i * 70}ms` }}
            aria-label={`Canal ${CHANNEL_LABELS[ch]}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">{CHANNEL_LABELS[ch]}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                    configured ? "border-ok/40 bg-ok/10 text-ok" : "border-white/10 bg-white/[0.04] text-muted"
                  }`}
                >
                  {configured ? "Configurado" : "Sin configurar"}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-xs text-muted">
                  {SOURCE_LABELS[source] ?? source}
                </span>
                {testState[ch] ? badgeFor(testState[ch]) : null}
              </div>
            </div>

            {ch === "MOCK" ? (
              <p className="mt-3 text-sm text-muted">
                Modo simulado: las notificaciones se registran sin enviarse a ningún servicio externo. Útil para probar
                reglas y el flujo de alertas de extremo a extremo.
              </p>
            ) : null}

            {ch === "TELEGRAM" ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="botToken">Bot token</label>
                  <input id="botToken" className={`${inputCls} font-mono`} value={telegram.botToken} onChange={(e) => setTelegram({ ...telegram, botToken: e.target.value })} placeholder="123456:ABC-DEF…" />
                </div>
                <div>
                  <label className={labelCls} htmlFor="chatId">Chat ID</label>
                  <input id="chatId" className={`${inputCls} font-mono`} value={telegram.chatId} onChange={(e) => setTelegram({ ...telegram, chatId: e.target.value })} placeholder="-100123456789" />
                </div>
              </div>
            ) : null}

            {ch === "DISCORD" ? (
              <div className="mt-4">
                <label className={labelCls} htmlFor="webhookUrl">Webhook URL</label>
                <input id="webhookUrl" className={`${inputCls} font-mono`} value={discord.webhookUrl} onChange={(e) => setDiscord({ ...discord, webhookUrl: e.target.value })} placeholder="https://discord.com/api/webhooks/…" />
              </div>
            ) : null}

            {ch === "EMAIL" ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="smtpHost">Servidor SMTP</label>
                  <input id="smtpHost" className={inputCls} value={email.host} onChange={(e) => setEmail({ ...email, host: e.target.value })} placeholder="smtp.example.com" />
                </div>
                <div>
                  <label className={labelCls} htmlFor="smtpPort">Puerto</label>
                  <input id="smtpPort" type="number" className={inputCls} value={email.port} onChange={(e) => setEmail({ ...email, port: e.target.value })} placeholder="587" />
                </div>
                <div>
                  <label className={labelCls} htmlFor="smtpUser">Usuario</label>
                  <input id="smtpUser" className={inputCls} value={email.user} onChange={(e) => setEmail({ ...email, user: e.target.value })} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="smtpPass">Contraseña</label>
                  <input id="smtpPass" type="password" className={inputCls} value={email.pass} onChange={(e) => setEmail({ ...email, pass: e.target.value })} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="emailFrom">Remitente</label>
                  <input id="emailFrom" className={inputCls} value={email.from} onChange={(e) => setEmail({ ...email, from: e.target.value })} placeholder="alertas@example.com" />
                </div>
                <div>
                  <label className={labelCls} htmlFor="emailTo">Destinatario</label>
                  <input id="emailTo" className={inputCls} value={email.to} onChange={(e) => setEmail({ ...email, to: e.target.value })} placeholder="tu@example.com" />
                </div>
              </div>
            ) : null}

            {ch !== "MOCK" ? (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" className={btn} onClick={() => void save(ch)} disabled={busy === `save-${ch}`}>
                  {busy === `save-${ch}` ? "Guardando…" : "Guardar configuración"}
                </button>
                <button type="button" className={btn} onClick={() => void test(ch)} disabled={busy === `test-${ch}`}>
                  {busy === `test-${ch}` ? "Enviando…" : "Probar alerta"}
                </button>
                {saved[ch] ? <span className={`pp-pop text-xs ${saved[ch] === "Guardado correctamente" ? "text-ok" : "text-bad"}`}>{saved[ch]}</span> : null}
              </div>
            ) : (
              <div className="mt-4">
                <button type="button" className={btn} onClick={() => void test(ch)} disabled={busy === `test-${ch}`}>
                  {busy === `test-${ch}` ? "Enviando…" : "Probar alerta"}
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
