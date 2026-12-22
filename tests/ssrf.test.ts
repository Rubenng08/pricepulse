import { describe, it, expect, beforeEach } from "vitest";
import { assertSafeUrl, UrlBlockedError } from "@/services/scraper/urlGuard";

describe("SSRF protection: assertSafeUrl", () => {
  beforeEach(() => {
    process.env.ALLOW_INTERNAL_TARGETS = "true";
  });

  it("allows public http(s) URLs", () => {
    expect(() => assertSafeUrl("https://example.com/product")).not.toThrow();
    expect(() => assertSafeUrl("http://shop.example.co.uk/p/1")).not.toThrow();
  });

  it("blocks non-HTTP protocols", () => {
    for (const url of ["file:///etc/passwd", "ftp://example.com/x", "gopher://x.com", "data:text/html,x", "javascript:alert(1)"]) {
      expect(() => assertSafeUrl(url)).toThrow(UrlBlockedError);
    }
  });

  it("blocks malformed URLs and embedded credentials", () => {
    expect(() => assertSafeUrl("not a url")).toThrow(UrlBlockedError);
    expect(() => assertSafeUrl("https://user:pass@example.com")).toThrow(UrlBlockedError);
  });

  it("blocks loopback and localhost", () => {
    expect(() => assertSafeUrl("http://127.0.0.1:3000/api")).toThrow(UrlBlockedError);
    expect(() => assertSafeUrl("http://localhost/admin")).toThrow(UrlBlockedError);
    expect(() => assertSafeUrl("http://[::1]/")).toThrow(UrlBlockedError);
  });

  it("blocks cloud metadata endpoint 169.254.169.254", () => {
    expect(() => assertSafeUrl("http://169.254.169.254/latest/meta-data")).toThrow(UrlBlockedError);
  });

  it("blocks private IPv4 ranges (10.x, 192.168.x, 172.16-31.x)", () => {
    expect(() => assertSafeUrl("http://10.0.0.5/")).toThrow(UrlBlockedError);
    expect(() => assertSafeUrl("http://192.168.1.1/")).toThrow(UrlBlockedError);
    expect(() => assertSafeUrl("http://172.16.0.9/")).toThrow(UrlBlockedError);
    expect(() => assertSafeUrl("http://172.31.255.255/")).toThrow(UrlBlockedError);
  });

  it("blocks internal hostnames", () => {
    expect(() => assertSafeUrl("http://db.internal/")).toThrow(UrlBlockedError);
    expect(() => assertSafeUrl("http://printer.local/")).toThrow(UrlBlockedError);
  });

  it("allows built-in mock targets when ALLOW_INTERNAL_TARGETS=true", () => {
    expect(() => assertSafeUrl("http://localhost:3000/api/mock-targets/gpu-price")).not.toThrow();
    expect(() => assertSafeUrl("http://127.0.0.1:3000/api/mock-targets/jobs-feed")).not.toThrow();
  });

  it("blocks mock targets when ALLOW_INTERNAL_TARGETS=false", () => {
    process.env.ALLOW_INTERNAL_TARGETS = "false";
    expect(() => assertSafeUrl("http://localhost:3000/api/mock-targets/gpu-price")).toThrow(UrlBlockedError);
    process.env.ALLOW_INTERNAL_TARGETS = "true";
  });

  it("blocks IPv4-mapped IPv6 private addresses", () => {
    expect(() => assertSafeUrl("http://[::ffff:127.0.0.1]/")).toThrow(UrlBlockedError);
    expect(() => assertSafeUrl("http://[::ffff:10.0.0.1]/")).toThrow(UrlBlockedError);
  });
});
