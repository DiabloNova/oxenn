import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  language: "en",
  getBrandIntelligenceOverviewAction: vi.fn(),
}));

vi.mock("@/components/ThemeProvider", () => ({
  useTheme: () => ({ language: mocks.language, direction: mocks.language === "fa" ? "rtl" : "ltr" }),
}));
vi.mock("@/app/actions/brand-intelligence", () => ({
  getBrandIntelligenceOverviewAction: mocks.getBrandIntelligenceOverviewAction,
}));

import BrandMonitoringPage from "@/app/[locale]/dashboard/brand-monitoring/page";

const metrics = {
  overallAuthorityScore: 0,
  mentionCoverage: 0,
  modelCoverage: 0,
  recommendationPresenceScore: 0,
  positiveContextRatio: 0,
  citationSupportScore: 0,
  associationStrength: 0,
};

describe("BrandMonitoringPage single-Brand Workspace contract", () => {
  beforeEach(() => {
    mocks.language = "en";
    mocks.getBrandIntelligenceOverviewAction.mockReset();
  });

  afterEach(() => cleanup());

  it("loads the single Brand without rendering a Brand selector", async () => {
    mocks.getBrandIntelligenceOverviewAction.mockResolvedValue({
      success: true,
      result: { status: "ready", authorityMetrics: metrics, associations: [], alerts: [] },
    });

    render(<BrandMonitoringPage />);

    expect(await screen.findByText("AI Brand Authority")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /Select a Brand/ })).not.toBeInTheDocument();
    expect(mocks.getBrandIntelligenceOverviewAction).toHaveBeenCalledWith();
  });

  it("shows a fail-closed state when legacy data contains multiple Brands", async () => {
    mocks.getBrandIntelligenceOverviewAction.mockResolvedValue({
      success: true,
      result: {
        status: "profile-not-ready",
        message: "This Workspace contains multiple Brand records. Editing is paused until the data inconsistency is resolved.",
      },
    });

    render(<BrandMonitoringPage />);

    expect(await screen.findByText(/multiple Brand records/)).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /Select a Brand/ })).not.toBeInTheDocument();
  });
});
