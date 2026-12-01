import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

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

const brands = [
  { id: "brand-1", name: "Brand One" },
  { id: "brand-2", name: "Brand Two" },
];

const metrics = {
  overallAuthorityScore: 0,
  mentionCoverage: 0,
  modelCoverage: 0,
  recommendationPresenceScore: 0,
  positiveContextRatio: 0,
  citationSupportScore: 0,
  associationStrength: 0,
};

function readyResult(brandIndex: number) {
  return {
    success: true,
    result: {
      status: "ready",
      brands,
      brand: brands[brandIndex],
      authorityMetrics: metrics,
      associations: [],
      alerts: [],
    },
  };
}

describe("BrandMonitoringPage multi-Brand selection", () => {
  beforeEach(() => {
    mocks.language = "en";
    mocks.getBrandIntelligenceOverviewAction.mockReset();
    mocks.getBrandIntelligenceOverviewAction
      .mockResolvedValueOnce({
        success: true,
        result: {
          status: "brand-selection-required",
          message: "Select a Brand.",
          brands,
        },
      })
      .mockResolvedValueOnce(readyResult(0))
      .mockResolvedValue(readyResult(1));
  });

  afterEach(() => {
    cleanup();
  });

  it("keeps the Brand selector available after a profile is ready and permits switching", async () => {
    render(<BrandMonitoringPage />);

    const selector = await screen.findByRole("combobox", { name: "Select a Brand" });
    fireEvent.change(selector, { target: { value: "brand-1" } });

    await waitFor(() => {
      expect(mocks.getBrandIntelligenceOverviewAction).toHaveBeenLastCalledWith("brand-1");
    });
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "Select a Brand" })).toHaveValue("brand-1");
    });

    fireEvent.change(screen.getByRole("combobox", { name: "Select a Brand" }), {
      target: { value: "brand-2" },
    });

    await waitFor(() => {
      expect(mocks.getBrandIntelligenceOverviewAction).toHaveBeenLastCalledWith("brand-2");
    });
    expect(await screen.findByRole("combobox", { name: "Select a Brand" })).toHaveValue("brand-2");
  });

  it("renders a selection request returned through the explicit no-fallback error contract", async () => {
    mocks.getBrandIntelligenceOverviewAction.mockReset().mockResolvedValue({
      success: false,
      error: "BrandSelectionRequired",
      details: {
        code: "BRAND_SELECTION_REQUIRED",
        message: "Choose the Brand for this Workspace.",
        brands,
      },
    });

    render(<BrandMonitoringPage />);

    expect(await screen.findByRole("combobox", { name: "Select a Brand" })).toBeInTheDocument();
    expect(screen.getByText("Choose the Brand for this Workspace.")).toBeInTheDocument();
  });
});
