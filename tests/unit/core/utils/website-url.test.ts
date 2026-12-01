import { describe, expect, it } from "vitest";
import { normalizeWebsiteDomain, normalizeWebsiteUrl } from "@/core/utils/website-url";

describe("Website URL normalization", () => {
  it("keeps the actual www host in the origin while using a canonical lookup key", () => {
    expect(normalizeWebsiteUrl(" HTTPS://WWW.Example.COM:8443/path?q=1#section ")).toEqual({
      domain: "example.com",
      normalizedUrl: "https://www.example.com:8443"
    });
  });

  it("normalizes default ports and trailing DNS dots", () => {
    expect(normalizeWebsiteUrl("https://WWW.Example.COM.:443/about")).toEqual({
      domain: "example.com",
      normalizedUrl: "https://www.example.com"
    });
  });

  it("uses the same canonical lookup key for bare domains and full URLs", () => {
    expect(normalizeWebsiteDomain("WWW.Example.COM")).toBe("example.com");
    expect(normalizeWebsiteDomain("https://www.example.com/about")).toBe("example.com");
    expect(normalizeWebsiteDomain("https://example.com")).toBe("example.com");
  });

  it.each(["", "   ", "ftp://example.com", "https://user:pass@example.com", "https://www."])(
    "rejects unsafe or invalid website input %j",
    (value) => {
      expect(normalizeWebsiteUrl(value)).toBeNull();
      expect(normalizeWebsiteDomain(value)).toBeNull();
    }
  );
});
