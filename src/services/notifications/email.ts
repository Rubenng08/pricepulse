import { getEnv } from "@/lib/env";
import type { Notifier, NotifyResult } from "./index";

export function emailNotifier(config?: {
  host: string; port: number; user: string; pass: string; from: string; to: string;
}): Notifier {
  const env = getEnv();
  const host = config?.host || env.SMTP_HOST;
  const to = config?.to || env.EMAIL_TO;
  const from = config?.from || env.EMAIL_FROM;
  return {
    channel: "EMAIL",
    isConfigured() {
      return Boolean(host && to);
    },
    async send(message: string): Promise<NotifyResult> {
      if (!host || !to) {
        return { state: "SIMULATED", recipient: to || "unset", payload: message };
      }
      // SMTP delivery is delegated to the container's sendmail relay or a
      // provider API in production. Without an explicit relay we mark FAILED.
      // (Kept dependency-free by design; see README "Email channel".)
      return {
        state: "FAILED",
        recipient: to,
        error: "SMTP relay not configured for direct sending (see README)",
        payload: message,
      };
    },
  };
}

/** Minimal HTML email template for providers that accept HTML bodies. */
export function renderEmailHtml(title: string, message: string, url: string): string {
  return `<!doctype html><html><body style="font-family:Inter,Arial,sans-serif;background:#0a0b10;color:#e6e8ef;padding:32px">
  <h2 style="color:#818cf8;margin:0 0 12px">⚡ ${title}</h2>
  <p style="font-size:15px;line-height:1.5;white-space:pre-line">${message}</p>
  <a href="${url}" style="color:#818cf8">Ver monitor</a>
  </body></html>`;
}
