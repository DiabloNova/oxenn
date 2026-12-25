import { describe, expect, it } from "vitest";
import { dashboardNavigation, isDashboardRouteActive } from "@/config/dashboardNavigation";

describe("dashboard SEO navigation", () => {
  const seoItem = dashboardNavigation
    .flatMap((section) => section.items)
    .find((item) => item.id === "seo");

  it("exposes the SEO overview and domain verification as expandable child routes", () => {
    expect(seoItem).toBeDefined();
    expect(seoItem?.href).toBeUndefined();
    expect(seoItem?.children).toEqual([
      expect.objectContaining({ id: "seo-overview", href: "/dashboard/seo", exact: true }),
      expect.objectContaining({ id: "seo-domain-verification", href: "/dashboard/seo/domain-verification" }),
    ]);
  });

  it("keeps the overview exact while activating the SEO group for its child route", () => {
    const overview = seoItem?.children?.find((child) => child.id === "seo-overview");
    const verification = seoItem?.children?.find((child) => child.id === "seo-domain-verification");

    expect(isDashboardRouteActive("/en/dashboard/seo", overview?.href, "en", overview?.exact)).toBe(true);
    expect(isDashboardRouteActive("/en/dashboard/seo/domain-verification", overview?.href, "en", overview?.exact)).toBe(false);
    expect(isDashboardRouteActive("/en/dashboard/seo/domain-verification", verification?.href, "en")).toBe(true);
  });
});
