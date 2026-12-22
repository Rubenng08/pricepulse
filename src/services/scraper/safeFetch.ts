import { getEnv } from "@/lib/env";
import { assertSafeUrl, resolveAndValidate, UrlBlockedError } from "./urlGuard";

/**
 * Hardened fetch: SSRF validation (pre + post DNS), AbortController timeout,
 * response size cap and exponential backoff retries on transient failures
 * (network errors, HTTP 429 and 5xx).
 */

export type SafeFetchResult = {
  ok: boolean;
  status: number;
  body: string | null;
  responseTimeMs: number;
  error: string | null;
  attempts: number;
};

export type SafeFetchOptions = {
  timeoutMs?: number;
  maxRetries?: number;
  maxBodyBytes?: number;
  userAgent?: string;
  allowInternal?: boolean;
};

function isRetryable(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

export async function safeFetchText(rawUrl: string, opts: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const env = getEnv();
  const timeoutMs = opts.timeoutMs ?? env.CHECK_TIMEOUT_MS;
  const maxRetries = opts.maxRetries ?? env.CHECK_MAX_RETRIES;
  const maxBodyBytes = opts.maxBodyBytes ?? env.CHECK_MAX_BODY_BYTES;
  const userAgent = opts.userAgent ?? env.USER_AGENT;

  // Pre-flight SSRF validation (throws UrlBlockedError immediately, no retries).
  const url = assertSafeUrl(rawUrl, { allowInternal: opts.allowInternal });
  await resolveAndValidate(url, { allowInternal: opts.allowInternal });

  let lastError: string | null = null;
  let lastStatus = 0;
  let attempts = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    attempts++;
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        redirect: "follow",
        headers: {
          "User-Agent": userAgent,
          Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        },
      });
      lastStatus = res.status;

      if (!res.ok && isRetryable(res.status) && attempt < maxRetries) {
        lastError = `HTTP ${res.status} (retryable)`;
        await backoff(attempt);
        continue;
      }

      // Cap the response size while streaming to avoid OOM on huge payloads.
      const declared = Number(res.headers.get("content-length") ?? 0);
      if (declared > maxBodyBytes) {
        return {
          ok: false,
          status: res.status,
          body: null,
          responseTimeMs: Date.now() - started,
          error: `Response too large (${declared} bytes > ${maxBodyBytes})`,
          attempts,
        };
      }
      const reader = res.body?.getReader();
      let body = "";
      if (reader) {
        const decoder = new TextDecoder();
        let received = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          received += value.byteLength;
          if (received > maxBodyBytes) {
            await reader.cancel();
            return {
              ok: false,
              status: res.status,
              body: null,
              responseTimeMs: Date.now() - started,
              error: `Response exceeded ${maxBodyBytes} bytes while streaming`,
              attempts,
            };
          }
          body += decoder.decode(value, { stream: true });
        }
        body += decoder.decode();
      } else {
        body = "";
      }

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          body: null,
          responseTimeMs: Date.now() - started,
          error: `HTTP ${res.status}`,
          attempts,
        };
      }

      return { ok: true, status: res.status, body, responseTimeMs: Date.now() - started, error: null, attempts };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastError = controller.signal.aborted ? `Timeout after ${timeoutMs}ms` : msg;
      if (attempt < maxRetries) {
        await backoff(attempt);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    status: lastStatus,
    body: null,
    responseTimeMs: 0,
    error: lastError ?? "Unknown fetch failure",
    attempts,
  };
}

/** Exponential backoff with jitter: 300ms, 600ms, 1200ms... */
export async function backoff(attempt: number, baseMs = 300): Promise<void> {
  const jitter = Math.random() * 0.3 * baseMs;
  await new Promise((r) => setTimeout(r, baseMs * 2 ** attempt + jitter));
}

export { UrlBlockedError };
