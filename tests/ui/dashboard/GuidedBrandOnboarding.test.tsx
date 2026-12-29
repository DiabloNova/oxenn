import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  language: "en",
  pathname: "/en/dashboard/brand/onboarding",
  push: vi.fn(),
  discoverCompetitorsAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  usePathname: () => mocks.pathname,
}));
vi.mock("@/components/ThemeProvider", () => ({
  useTheme: () => ({
    language: mocks.language,
    direction: mocks.language === "fa" ? "rtl" : "ltr",
  }),
}));
vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({ session: { user: { id: "user-1" } } }),
}));
vi.mock("@/app/actions/competitor-discovery", () => ({
  discoverCompetitorsAction: mocks.discoverCompetitorsAction,
}));

import { GuidedBrandOnboarding } from "@/components/features/dashboard/GuidedBrandOnboarding";

function searchResult(candidates: Array<Record<string, unknown>>) {
  return {
    success: true as const,
    result: {
      candidates,
      provider: "brave" as const,
      expandedGeography: false,
      expansionMode: "none" as const,
      searchedAt: "2026-12-29T00:00:00.000Z",
    },
  };
}

async function advanceToCompetitors(locale: "en" | "fa") {
  const isFa = locale === "fa";
  const nextLabel = isFa ? "بعدی" : "Continue";

  await screen.findByText(isFa ? "مرحله ۱ از ۵" : "Step 1 of 5");
  fireEvent.click(screen.getByRole("button", { name: nextLabel }));

  fireEvent.change(screen.getByPlaceholderText("https://example.com"), {
    target: { value: "https://example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: nextLabel }));

  fireEvent.change(screen.getByLabelText(isFa ? "نام اصلی برند" : "Canonical Brand name"), {
    target: { value: "Example Brand" },
  });
  fireEvent.change(screen.getByLabelText(isFa ? "حوزه فعالیت برند" : "Business sector"), {
    target: { value: "technology_software" },
  });
  fireEvent.click(screen.getByRole("button", { name: nextLabel }));

  fireEvent.change(screen.getByLabelText(isFa ? "کشور محل تأسیس" : "Country of establishment"), {
    target: { value: "Germany" },
  });
  fireEvent.change(screen.getByLabelText(isFa ? "زبان اصلی" : "Primary language"), {
    target: { value: "en" },
  });
  fireEvent.click(screen.getByRole("button", { name: nextLabel }));

  await waitFor(() => expect(mocks.discoverCompetitorsAction).toHaveBeenCalledTimes(1));
}

describe("GuidedBrandOnboarding competitor completion", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.language = "en";
    mocks.pathname = "/en/dashboard/brand/onboarding";
    mocks.push.mockReset();
    mocks.discoverCompetitorsAction.mockReset().mockResolvedValue(searchResult([]));
  });

  afterEach(() => cleanup());

  it.each(["en", "fa"] as const)(
    "allows zero competitors and persists the draft before navigating to the %s pricing route",
    async (locale) => {
      mocks.language = locale;
      mocks.pathname = `/${locale}/dashboard/brand/onboarding`;
      render(<GuidedBrandOnboarding />);

      await advanceToCompetitors(locale);

      const continueLabel = locale === "fa" ? "ادامه به صفحه تعرفه‌ها" : "Continue to pricing";
      await waitFor(() => expect(screen.getByRole("button", { name: continueLabel })).toBeEnabled());
      fireEvent.click(screen.getByRole("button", { name: continueLabel }));

      expect(mocks.push).toHaveBeenCalledWith(`/${locale}/pricing`);
      const rawDraft = window.localStorage.getItem("oxenn:guided-brand-onboarding:v2:user-1");
      expect(rawDraft).not.toBeNull();
      expect(JSON.parse(rawDraft!).data).toMatchObject({
        brandName: "Example Brand",
        businessSector: "technology_software",
        country: "Germany",
        competitors: [],
      });
    },
  );

  it("preserves a selected suggestion when the user searches the same market again", async () => {
    mocks.discoverCompetitorsAction
      .mockResolvedValueOnce(searchResult([{
        domain: "rival.example",
        name: "Rival",
        url: "https://rival.example",
        title: "Rival",
        description: "A competitor",
        provider: "brave",
        rank: 1,
        evidenceQuery: "Example Brand competitors",
        manuallyAdded: false,
      }]))
      .mockResolvedValueOnce(searchResult([{
        domain: "another.example",
        name: "Another",
        url: "https://another.example",
        title: "Another",
        description: "Another competitor",
        provider: "brave",
        rank: 2,
        evidenceQuery: "Example Brand competitors",
        manuallyAdded: false,
      }]));

    render(<GuidedBrandOnboarding />);
    await advanceToCompetitors("en");

    fireEvent.click(await screen.findByRole("button", { name: "Rival" }));
    expect(await screen.findByRole("cell", { name: "Rival" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Search again" }));
    await screen.findByRole("button", { name: "Another" });

    expect(screen.getByRole("cell", { name: "Rival" })).toBeInTheDocument();
    expect(mocks.discoverCompetitorsAction).toHaveBeenCalledTimes(2);
  });
});
