import net from "node:net";

/**
 * SSRF protection: only http/https URLs pointing at public hosts are allowed.
 * Loopback, link-local (incl. cloud metadata 169.254.169.254), private and
 * reserved ranges are blocked. The built-in mock targets (same-origin
 * /api/mock-targets/*) are explicitly whitelisted when
 * ALLOW_INTERNAL_TARGETS=true so the demo works out of the box.
 */

export class UrlBlockedError extends Error {
  constructor(reason: string) {
    super(`URL blocked by SSRF protection: ${reason}`);
    this.name = "UrlBlockedError";
  }
}

const MOCK_PREFIX = "/api/mock-targets/";

/** url.hostname keeps brackets for IPv6 ("[::1]") — normalize. */
function bareHostname(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, "");
}

/** Fresh read so tests (and runtime toggles) are not affected by env caching. */
function internalAllowedByEnv(): boolean {
  const v = process.env.ALLOW_INTERNAL_TARGETS;
  return v === "true" || v === "1";
}

function isMockTargetPath(pathname: string): boolean {
  return pathname.startsWith(MOCK_PREFIX);
}

function isPrivateIpv4(host: string): boolean {
  const octets = host.split(".").map(Number);
  if (octets.length !== 4 || octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
  if (a === 192 && b === 168) return true; // 192.168/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0 && (octets[2] === 0 || octets[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast + reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const addr = ip.toLowerCase();
  if (addr === "::" || addr === "::1") return true;
  if (addr.startsWith("fe80")) return true; // link-local
  if (addr.startsWith("fc") || addr.startsWith("fd")) return true; // ULA
  if (addr.startsWith("ff")) return true; // multicast
  // IPv4-mapped ::ffff:127.0.0.1 etc. — also in URL-compressed hex form ::ffff:7f00:1
  const mapped = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIpv4(mapped[1]);
  const mappedHex = addr.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    return isPrivateIpv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  return false;
}

function isInternalHost(hostname: string, ip: string | null): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h === "0.0.0.0") return true;
  if (h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (ip) {
    if (net.isIPv4(ip)) return isPrivateIpv4(ip);
    if (net.isIPv6(ip)) return isPrivateIpv6(ip);
  }
  if (net.isIPv4(h)) return isPrivateIpv4(h);
  if (net.isIPv6(h)) return isPrivateIpv6(h);
  return false;
}

export type UrlGuardOptions = {
  /** Allow internal/loopback targets (used by the built-in demo monitors). */
  allowInternal?: boolean;
};

export function assertSafeUrl(rawUrl: string, opts: UrlGuardOptions = {}): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UrlBlockedError("malformed URL");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UrlBlockedError(`protocol "${url.protocol}" not allowed`);
  }
  if (url.username || url.password) {
    throw new UrlBlockedError("credentials in URL not allowed");
  }

  const internalAllowed = opts.allowInternal ?? internalAllowedByEnv();
  const host = bareHostname(url.hostname);
  if (isMockTargetPath(url.pathname) && (host === "localhost" || host === "127.0.0.1")) {
    if (internalAllowed) return url;
    throw new UrlBlockedError("internal mock targets disabled");
  }

  if (isInternalHost(host, null)) {
    throw new UrlBlockedError("internal/private host");
  }
  return url;
}

/**
 * Resolve the hostname and reject private IPs even behind DNS.
 * Called right before fetch to narrow the TOCTOU window.
 */
export async function resolveAndValidate(url: URL, opts: UrlGuardOptions = {}): Promise<void> {
  const internalAllowed = opts.allowInternal ?? internalAllowedByEnv();
  const host = bareHostname(url.hostname);
  if (isMockTargetPath(url.pathname) && (host === "localhost" || host === "127.0.0.1")) {
    if (internalAllowed) return;
    throw new UrlBlockedError("internal mock targets disabled");
  }
  if (net.isIPv4(host)) {
    if (isPrivateIpv4(host)) throw new UrlBlockedError("private IPv4 address");
    return;
  }
  if (net.isIPv6(host)) {
    if (isPrivateIpv6(host)) throw new UrlBlockedError("private IPv6 address");
    return;
  }
  try {
    const { lookup } = await import("node:dns/promises");
    const addrs = await lookup(host, { all: true, verbatim: true });
    for (const addr of addrs) {
      if (net.isIPv4(addr.address) ? isPrivateIpv4(addr.address) : isPrivateIpv6(addr.address)) {
        throw new UrlBlockedError(`hostname resolves to private address ${addr.address}`);
      }
    }
  } catch (err) {
    if (err instanceof UrlBlockedError) throw err;
    throw new UrlBlockedError(`DNS resolution failed: ${(err as Error).message}`);
  }
}
