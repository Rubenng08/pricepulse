# ⚡ PricePulse

**EN** · Price, availability and content-change monitor with a background worker, event-driven alert engine and a dark-first dashboard. Third star project of the [Rubenng08](https://github.com/Rubenng08) trilogy: transactional SaaS (`bookflow-saas`), reliable LLM integration (`docupulse-ai`) and now **real automation** — schedulers, resilient scraping, notifications, Docker and testing.

**ES** · Monitor de precios, disponibilidad y cambios web con worker en segundo plano, motor de alertas orientado a eventos y dashboard dark-first. Tercer proyecto estrella de la trilogía de [Rubenng08](https://github.com/Rubenng08): SaaS transaccional (`bookflow-saas`), integración fiable de LLMs (`docupulse-ai`) y ahora **automatización real** — schedulers, scraping resiliente, notificaciones, Docker y testing.

---

## ✨ Highlights / Puntos fuertes

| Area | What you get |
| --- | --- |
| 🎯 Monitors | 3 types: **PRICE** (CSS/JSON extraction + currency normalization), **STOCK** (keyword/state), **CONTENT** (SHA-256 diff) |
| 🔔 Alert engine | 7 pure rules (`PRICE_BELOW`, `PRICE_ABOVE`, `PRICE_DROP_PERCENT`, `IN_STOCK`, `OUT_OF_STOCK`, `CONTENT_CHANGED`, `HTTP_ERROR`) + cooldown/anti-spam |
| 📬 Notifications | Decoupled adapters: **Telegram**, **Discord webhook**, **Email** and a mandatory **mock/log** deterministic mode |
| ⏱️ Scheduler | `POST /api/cron/run` (protected by `CRON_SECRET`) for dev/external cron **and** a dedicated worker (`npm run worker`) with DB-level locking |
| 🛡️ Security | SSRF validation (pre-fetch + DNS resolution), timeouts, exponential backoff, body-size cap, per-request User-Agent |
| 🧪 Testing | 52 Vitest unit tests: price normalization, all alert rules, cooldown, SSRF, hashing, mock notifier |
| 🐳 Docker | Multi-stage `Dockerfile`, `docker-compose.yml` (optional PostgreSQL profile), `.dockerignore` |
| 🖥️ Dashboard | Dark-first UI (Linear/Vercel style): KPIs, sparklines, Recharts history with threshold line, live "check now", alert center |

## 🏗️ Architecture / Arquitectura

```
                     ┌────────────────────────────────────────────────┐
   ┌──────────┐      │               Next.js App (port 3000)          │
   │ Browser  │─────▶│  Dashboard UI ── REST API (/api/monitors, ...) │
   └──────────┘      └───────────────┬────────────────────────────────┘
                                     │ reads/writes
   External cron ── POST /api/cron/run        ┌──────────────────┐
   (x-cron-secret) ──────────────────────────▶│  Scheduler engine │──▶ runCheck()
                                             │  (bounded pool)   │    │ claim/lock
                                             └──────────────────┘    ▼
   `npm run worker` (dedicated process) ─────▶ same engine, tick loop
                                                                     │
                              ┌──────────────────────────────────────┤
                              ▼                                      ▼
                    🛡️ safeFetchText (SSRF guard,             🧠 evaluateRule + cooldownAllows
                       timeout, backoff, size cap)                   │ triggered?
                              │                                      ▼
                              ▼                          📬 dispatchNotification
              🔍 extractFromBody                                │
              (cheerio CSS / JSON dot-path /                    ├─▶ Telegram / Discord / Email
               SHA-256 hash / price normalize)                  └─▶ Mock → NotificationLog(SIMULATED)
                              │
                              ▼
                    💾 SQLite / PostgreSQL (Prisma)
                    Monitor · AlertRule · CheckResult · AlertEvent · NotificationLog
```

Mock targets (`/api/mock-targets/*`) keep the demo fully self-contained: realistic HTML/JSON whose prices, stock and content change over time — no external sites, no flaky HTML.

## 🚀 Quick start / Inicio rápido

```bash
npm install                     # installs deps + prisma generate
cp .env.example .env            # defaults run in mock mode, zero credentials
npx prisma db push              # create SQLite schema
npm run db:seed                 # 5 demo monitors + 30 days of history
npm run dev                     # dashboard on http://localhost:3000
npm run worker                  # (separate terminal) background checks
npm test                        # 52 Vitest tests
```

With no Telegram/Discord/SMTP credentials, every notification is stored as `SIMULATED` in `NotificationLog` and printed to the console — the whole alert pipeline is observable out of the box.

### Docker / Docker Compose

```bash
docker compose up --build       # app (port 3000) + dedicated worker + SQLite volume
docker compose --profile pg up --build   # + PostgreSQL 16
```

To switch the Prisma datasource to PostgreSQL: `npm run db:pg` (rewrites the provider, schema and all models are 100% compatible).

### Worker modes / Modos del worker

| Mode | How | Use case |
| --- | --- | --- |
| Cron endpoint | `POST /api/cron/run` with header `x-cron-secret: $CRON_SECRET` | Vercel Cron, GitHub Actions, system crontab |
| Dedicated worker | `npm run worker` (30s tick loop, configurable concurrency) | production / Docker |

Both share `runDueChecks()`: every due, unpaused monitor is atomically claimed via `lockedAt` (stale locks auto-expire after 2 min), so two runners never process the same monitor twice.

## 🧪 Testing / Tests

```bash
npm test           # vitest run
npm run test:watch
```

Coverage focuses on the critical logic: price normalization (`"1.299,99 €"`, `"$49.50"`, `"€ 120"`, invalid values), every alert rule, cooldown/state-transition anti-spam, SSRF blocks (loopback, private ranges, cloud metadata, IPv4-mapped IPv6, bad protocols), hashing/JSON-path extraction and the deterministic mock notifier.

## 📁 Project structure

```
prisma/            schema.prisma (SQLite/PostgreSQL) + seed.ts
src/app/           pages (dashboard, detail, new, alerts, settings) + REST API + mock targets
src/components/    reusable UI + Recharts chart wrapper
src/schemas/       Zod schemas (monitors, rules, channels, env)
src/services/
  scraper/         safeFetch (SSRF+timeout+backoff), extractors, price normalizer, stock detector
  alerts/          pure rule evaluator + cooldown logic
  notifications/   telegram · discord · email · mock adapters + dispatcher
  scheduler/       runner (claiming, check pipeline, alert firing)
src/worker/        dedicated worker entrypoint
tests/             Vitest suite
```

## 📸 Screenshots / Capturas

| Dashboard | Monitors | Alerts | Settings |
| ---------- | ---------- | ---------- | ---------- |
| ![Dashboard](docs/screenshots/landing.png) | ![Monitors](docs/screenshots/monitors.png) | ![Alerts](docs/screenshots/alerts.png) | ![Settings](docs/screenshots/settings.png) |

## 🔐 Environment / Variables

See [.env.example](.env.example) — it matches the code exactly. Key flags: `CRON_SECRET`, `WORKER_CONCURRENCY`, `CHECK_TIMEOUT_MS`, `CHECK_MAX_RETRIES`, `CHECK_MAX_BODY_BYTES`, `ALLOW_INTERNAL_TARGETS` (only for the built-in mock targets), `TELEGRAM_*`, `DISCORD_WEBHOOK_URL`, `SMTP_*`.

## 🗺️ Roadmap

- [ ] Per-domain rate limiting persistence
- [ ] Alert digests (daily summary email)
- [ ] Public status pages per monitor
- [ ] Playwright E2E for the dashboard flows

---

MIT © [Rubenng08](https://github.com/Rubenng08)
