import { describe, expect, it } from "vitest";
import { normalizeWebsiteDomain, normalizeWebsiteUrl } from "@/core/utils/website-url";

describe("Website URL normalization", () => {
  it("keeps the actual www host in the origin while using a canonical lookup key", () => {
    expect(normalizeWebsiteUrl(" HTTPS://WWW.Example.COM:8443/path?q=1#section ")).toEqual({
      domain: "example.com",
      normalizedUrl: "https://www.example.com:8443",
    });
  });

  it("normalizes default ports and trailing DNS dots", () => {
    expect(normalizeWebsiteUrl("https://WWW.Example.COM.:443/about")).toEqual({
      domain: "example.com",
      normalizedUrl: "https://www.example.com",
    });
  });

  it("uses the same lookup key for www, bare domains, and full URLs", () => {
    expect(normalizeWebsiteDomain("WWW.Example.COM")).toBe("example.com");
    expect(normalizeWebsiteDomain("https://www.example.com/about")).toBe("example.com");
    expect(normalizeWebsiteDomain("https://example.com")).toBe("example.com");
    expect(normalizeWebsiteDomain("example.com.")).toBe("example.com");
  });

  it("drops paths, queries, and fragments without changing the host", () => {\n    expect(normalizeWebsiteUrl("https://acme.com/a path?q=1#section")).toEqual({\n      domain: "acme.com",\n      normalizedUrl: "https://acme.com",\n    });\n  });\n\n  it("accepts public domains with valid non-default ports", () => {
    expect(normalizeWebsiteUrl("http://example.com:8080/a")).toEqual({
      domain: "example.com",
      normalizedUrl: "http://example.com:8080",
    });
    expect(normalizeWebsiteUrl("https://example.com:8443")).toEqual({
      domain: "example.com",
      normalizedUrl: "https://example.com:8443",
    });
  });

  it.each([
    "127.0.0.1",
    "192.168.1.10",
    "10.0.0.1",
    "172.16.0.1",
    "0x7f000001",
    "[::1]",
    "[2001:db8::1]",
  ])("rejects IP literal %j", (value) => {
    expect(normalizeWebsiteUrl(value)).toBeNull();
    expect(normalizeWebsiteDomain(value)).toBeNull();
  });

  it.each([
    "localhost",
    "app.localhost",
    "example.localhost",
    "printer.local",
    "service.internal",
    "intranet",
    "test",
    "example.test",
    "example.example",
    "example.invalid",
    "host.home.arpa",
    "node.arpa",
    "hidden.onion",
    "name.alt",
  ])("rejects internal, single-label, or reserved hostname %j", (value) => {
    expect(normalizeWebsiteUrl(value)).toBeNull();
    expect(normalizeWebsiteDomain(value)).toBeNull();
  });

  it.each([
    "",
    "   ",
    null,
    undefined,
    42,
    {},
    "ftp://example.com",
    "file://example.com",
    "javascript:alert(1)",
    "https://user:pass@example.com",
    "https://user@example.com",
    "https://@example.com",
    "https://:@example.com",
    "https://www.",
    "https://example.com:99999",
    "https://example.com:",
    "https://example.com..",
    "https://-invalid-label.example",
    "https://invalid-label-.example",
    "https://example..com",
    "https://example.com/path with spaces",
  ])("rejects invalid Website input %j", (value) => {
    expect(normalizeWebsiteUrl(value)).toBeNull();
    expect(normalizeWebsiteDomain(value)).toBeNull();
  });
});
