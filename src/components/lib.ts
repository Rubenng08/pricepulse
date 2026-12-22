/** Shared frontend types + small formatting helpers. */

export type MonitorType = "PRICE" | "STOCK" | "CONTENT";
export type MonitorStatus = "OK" | "ALERT" | "ERROR" | "PAUSED" | "PENDING";
export type AlertRuleType =
  | "PRICE_BELOW"
  | "PRICE_ABOVE"
  | "PRICE_DROP_PERCENT"
  | "IN_STOCK"
  | "OUT_OF_STOCK"
  | "CONTENT_CHANGED"
  | "HTTP_ERROR";
export type Channel = "TELEGRAM" | "DISCORD" | "EMAIL" | "MOCK";
export type NotifState = "SENT" | "SIMULATED" | "FAILED";

export interface RuleSummary {
  type: AlertRuleType;
  threshold: number | null;
  dropPercent: number | null;
  cooldownMinutes: number;
  channels: Channel[];
}

export interface SparkPoint {
  at: string;
  value: number | null;
}

export interface MonitorListItem {
  id: string;
  name: string;
  url: string;
  type: MonitorType;
  selector: string | null;
  intervalMin: number;
  isPaused: boolean;
  status: MonitorStatus;
  lastValue: number | null;
  lastStockState: boolean | null;
  lastHttpCode: number | null;
  lastCheckedAt: string | null;
  rule: RuleSummary | null;
  variationPct: number | null;
  sparkline: SparkPoint[];
}

export interface CheckResultItem {
  id: string;
  state: "SUCCESS" | "FAILED";
  value: number | null;
  inStock: boolean | null;
  hash: string | null;
  httpCode: number | null;
  responseTimeMs: number | null;
  error: string | null;
  extracted: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  channel: Channel;
  state: NotifState;
  recipient: string | null;
  error: string | null;
  createdAt: string;
}

export interface AlertEventItem {
  id: string;
  ruleType: AlertRuleType;
  message: string;
  oldValue: number | null;
  newValue: number | null;
  changePct: number | null;
  createdAt: string;
  notifications: NotificationItem[];
}

export interface AlertRuleFull {
  id: string;
  type: AlertRuleType;
  threshold: number | null;
  dropPercent: number | null;
  stockKeyword: string | null;
  cooldownMinutes: number;
  channels: string;
}

export interface MonitorDetail {
  id: string;
  name: string;
  url: string;
  type: MonitorType;
  selector: string | null;
  intervalMin: number;
  isPaused: boolean;
  status: MonitorStatus;
  lastValue: number | null;
  lastStockState: boolean | null;
  lastHash: string | null;
  lastHttpCode: number | null;
  lastCheckedAt: string | null;
  alertRule: AlertRuleFull | null;
  checkResults: CheckResultItem[];
  alertEvents: AlertEventItem[];
  createdAt: string;
  updatedAt: string;
}

export interface StatsResponse {
  activeMonitors: number;
  pausedMonitors: number;
  checks24h: number;
  failed24h: number;
  alertsTotal: number;
  uptimePct: number;
  avgLatencyMs: number;
}

export interface ChannelStatus {
  channel: Channel;
  configured: boolean;
  source: string;
}

export interface WebhookTargetItem {
  id: string;
  channel: Channel;
  label: string;
  enabled: boolean;
  config: string;
}

export interface ChannelsResponse {
  channels: ChannelStatus[];
  targets: WebhookTargetItem[];
}

export function fmtEuro(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  return `${v.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function fmtRelTime(iso: string | null | undefined): string {
  if (!iso) return "nunca";
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.max(0, Math.floor(diff / 1000));
  if (s < 60) return `hace ${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return `hace ${d} d`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "medium" });
}

export function fmtInterval(min: number): string {
  if (min === 1440) return "24 horas";
  if (min === 60) return "1 hora";
  return `${min} min`;
}

export function ruleTypeLabel(t: AlertRuleType): string {
  const map: Record<AlertRuleType, string> = {
    PRICE_BELOW: "Precio por debajo de",
    PRICE_ABOVE: "Precio por encima de",
    PRICE_DROP_PERCENT: "Bajada de al menos %",
    IN_STOCK: "Se pone en stock",
    OUT_OF_STOCK: "Se agota",
    CONTENT_CHANGED: "Cambio de contenido",
    HTTP_ERROR: "Error HTTP",
  };
  return map[t];
}

export const RULE_TYPE_OPTIONS: AlertRuleType[] = [
  "PRICE_BELOW",
  "PRICE_ABOVE",
  "PRICE_DROP_PERCENT",
  "IN_STOCK",
  "OUT_OF_STOCK",
  "CONTENT_CHANGED",
  "HTTP_ERROR",
];

export const CHANNELS: Channel[] = ["TELEGRAM", "DISCORD", "EMAIL", "MOCK"];
