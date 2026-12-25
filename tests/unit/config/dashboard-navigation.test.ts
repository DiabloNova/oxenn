import { describe, expect, it } from "vitest";
import { dashboardNavigation, isDashboardRouteActive } from "@/config/dashboardNavigation";

describe("dashboard SEO navigation", () => {
  const seoItem = dashboardNavigation
    .flatMap((section) => section.items)
    .find((item) => item.id === "seo");

  it("preserves the SEO overview route and exposes domain verification as a child", () => {
    expect(seoItem?.href).toBe("/dashboard/seo");
    expect(seoItem?.exact).toBe(true);
    expect(seoItem?.activeRoutePrefixes).toEqual(["/dashboard/seo/domain-verification"]);
    expect(seoItem?.children).toEqual([
      expect.objectContaining({
        id: "seo-domain-verification",
        href: "/dashboard/seo/domain-verification",
      }),
    ]);
  });

  it("activates the SEO parent for the verification route without broadening the overview matcher", () => {
    expect(isDashboardRouteActive(
      "/en/dashboard/seo",
      seoItem?.href,
      "en",
      seoItem?.exact,
      seoItem?.activeRoutePrefixes,
    )).toBe(true);
    expect(isDashboardRouteActive(
      "/en/dashboard/seo/domain-verification",
      seoItem?.href,
      "en",
      seoItem?.exact,
      seoItem?.activeRoutePrefixes,
    )).toBe(true);
    expect(isDashboardRouteActive(
      "/en/dashboard/seo/technical",
      seoItem?.href,
      "en",
      seoItem?.exact,
      seoItem?.activeRoutePrefixes,
    )).toBe(false);
  });
});
