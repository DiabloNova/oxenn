import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { normalizeWebsiteUrl } from "@/core/utils/website-url";

const mocks = vi.hoisted(() => ({
  language: "en",
  pathname: "/en/dashboard/brand/onboarding",
  push: vi.fn(),
  discoverCompetitorsAction: vi.fn(),
  confirmBrandReadinessAction: vi.fn(),
  getConfirmedBrandReadinessAction: vi.fn(),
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
vi.mock("@/app/actions/brand-readiness", () => ({
  confirmBrandReadinessAction: mocks.confirmBrandReadinessAction,
  getConfirmedBrandReadinessAction: mocks.getConfirmedBrandReadinessAction,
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

  await screen.findByText(isFa ? "مرحله 1 از ۶" : "Step 1 of 6");
  fireEvent.click(screen.getByRole("button", { name: nextLabel }));

  const websiteInput = await screen.findByPlaceholderText("https://example.com");
  fireEvent.change(websiteInput, {
    target: { value: "https://brand.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: nextLabel }));

  const brandNameLabel = await screen.findByLabelText(isFa ? /نام اصلی برند/ : /Canonical Brand name/);
  fireEvent.change(brandNameLabel, {
    target: { value: "Example Brand" },
  });
  fireEvent.change(screen.getByRole("combobox"), {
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
    mocks.confirmBrandReadinessAction.mockReset().mockImplementation(async (request) => ({
      success: true, version: 1, confirmedAt: "2027-01-01T09:00:00.000Z",
      data: { ...request.data, websiteUrl: normalizeWebsiteUrl(request.data.websiteUrl)?.normalizedUrl ?? request.data.websiteUrl },
    }));
    mocks.getConfirmedBrandReadinessAction.mockReset().mockResolvedValue(null);
  });

  afterEach(() => cleanup());

  it.each(["en", "fa"] as const)(
    "requires three to six competitors and explicit confirmation before navigating to the %s pricing route",
    async (locale) => {
      const isFa = locale === "fa";
      mocks.language = locale;
      mocks.pathname = "/" + locale + "/dashboard/brand/onboarding";
      render(<GuidedBrandOnboarding />);

      await advanceToCompetitors(locale);

      const reviewLabel = isFa ? "بازبینی نهایی" : "Review and confirm";
      await waitFor(() => expect(screen.getByRole("button", { name: reviewLabel })).toBeEnabled());
      fireEvent.click(screen.getByRole("button", { name: reviewLabel }));
      expect(await screen.findByRole("alert")).toHaveTextContent(isFa ? "حداقل سه" : "at least three");

      const input = screen.getByLabelText(isFa ? "افزودن نام رقیب به‌صورت دستی" : "Add a competitor name manually");
      const addLabel = isFa ? "افزودن" : "Add";
      for (const name of ["Competitor A", "Competitor B", "Competitor C"]) {
        fireEvent.change(input, { target: { value: name } });
        fireEvent.click(screen.getByRole("button", { name: addLabel }));
      }

      fireEvent.click(screen.getByRole("button", { name: reviewLabel }));
      expect(await screen.findByRole("heading", { name: isFa ? "بازبینی و تأیید نهایی آمادگی برند" : "Review and confirm brand readiness" })).toBeInTheDocument();
      expect(mocks.confirmBrandReadinessAction).not.toHaveBeenCalled();
      expect(mocks.push).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("checkbox"));
      const confirmLabel = isFa ? "تأیید اطلاعات و ادامه به تعرفه‌ها" : "Confirm details and continue to pricing";
      fireEvent.click(screen.getByRole("button", { name: confirmLabel }));
      await waitFor(() => expect(mocks.confirmBrandReadinessAction).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/" + locale + "/pricing"));
      const rawDraft = window.localStorage.getItem("oxenn:guided-brand-onboarding:v2:user-1");
      expect(rawDraft).not.toBeNull();
      expect(JSON.parse(rawDraft!).data).toMatchObject({
        brandName: "Example Brand",
        businessSector: "technology_software",
        country: "Germany",
      });
      expect(JSON.parse(rawDraft!).data.competitors.filter((candidate: { selected: boolean }) => candidate.selected)).toHaveLength(3);
      expect(mocks.confirmBrandReadinessAction).toHaveBeenCalledWith(expect.objectContaining({
        confirmationAcknowledged: true,
        data: expect.objectContaining({
          brandName: "Example Brand",
          competitors: expect.arrayContaining([expect.objectContaining({ selected: true })]),
        }),
      }));
      expect(JSON.parse(rawDraft!).confirmation).toMatchObject({ version: 1, confirmedAt: "2027-01-01T09:00:00.000Z" });
    },
  );

  it("requires a city and province for local scope and passes them to automatic discovery", async () => {
    render(<GuidedBrandOnboarding />);
    await screen.findByText("Step 1 of 6");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByPlaceholderText("https://example.com"), {
      target: { value: "https://brand.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(await screen.findByLabelText(/Canonical Brand name/), { target: { value: "Example Brand" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "technology_software" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: /Local/ }));
    fireEvent.change(screen.getByLabelText("Country of establishment"), { target: { value: "Germany" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("city/region");

    fireEvent.change(screen.getByLabelText("City or local area"), { target: { value: "Munich" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("city/region");

    fireEvent.change(screen.getByLabelText("Province or region"), { target: { value: "Bavaria" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(mocks.discoverCompetitorsAction).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Review and confirm" })).toBeEnabled());
    expect(mocks.discoverCompetitorsAction).toHaveBeenCalledWith(expect.objectContaining({
      marketScope: "local",
      marketCity: "Munich",
      marketRegion: "Bavaria",
    }));
  });

  it("shows no more than six suggestions, hides all search controls and blocks a seventh competitor", async () => {
    mocks.discoverCompetitorsAction.mockResolvedValueOnce(searchResult(
      Array.from({ length: 8 }, (_, index) => ({
        domain: "rival-" + (index + 1) + ".com",
        name: "Competitor " + (index + 1),
        url: "https://rival-" + (index + 1) + ".com",
        title: "Competitor " + (index + 1),
        description: "A competitor",
        provider: "brave",
        rank: index + 1,
        evidenceQuery: "Example Brand competitors",
        manuallyAdded: false,
      })),
    ));

    render(<GuidedBrandOnboarding />);
    await advanceToCompetitors("en");

    for (let index = 1; index <= 6; index += 1) {
      await screen.findByRole("button", { name: "Competitor " + index });
    }
    expect(screen.queryByRole("button", { name: "Competitor 7" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Search again/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Searching...")).not.toBeInTheDocument();

    for (let index = 1; index <= 6; index += 1) {
      fireEvent.click(screen.getByRole("button", { name: "Competitor " + index }));
    }
    expect(screen.getAllByRole("row")).toHaveLength(7);

    fireEvent.change(screen.getByLabelText("Add a competitor name manually"), {
      target: { value: "Seventh competitor" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("up to six");
    expect(screen.getAllByRole("row")).toHaveLength(7);
  });

  it("does not repeat a completed automatic search when returning to the competitor step", async () => {
    mocks.discoverCompetitorsAction.mockResolvedValueOnce(searchResult([{
      domain: "rival.com",
      name: "Rival",
      url: "https://rival.com",
      title: "Rival",
      description: "A competitor",
      provider: "brave",
      rank: 1,
      evidenceQuery: "Example Brand competitors",
      manuallyAdded: false,
    }]));

    render(<GuidedBrandOnboarding />);
    await advanceToCompetitors("en");

    fireEvent.click(await screen.findByRole("button", { name: "Rival" }));
    expect(await screen.findByRole("cell", { name: "Rival" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rival" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { name: "Your brand's competitors" });

    expect(screen.getByRole("cell", { name: "Rival" })).toBeInTheDocument();
    expect(mocks.discoverCompetitorsAction).toHaveBeenCalledTimes(1);
  });

  it("retries automatic discovery after a failed request when returning to the competitor step", async () => {
    mocks.discoverCompetitorsAction
      .mockResolvedValueOnce({ success: false, code: "SEARCH_UNAVAILABLE" })
      .mockResolvedValueOnce(searchResult([{
        domain: "rival.com",
        name: "Rival",
        url: "https://rival.com",
        title: "Rival",
        description: "A competitor",
        provider: "brave",
        rank: 1,
        evidenceQuery: "Example Brand competitors",
        manuallyAdded: false,
      }]));

    render(<GuidedBrandOnboarding />);
    await advanceToCompetitors("en");
    expect(await screen.findByRole("alert")).toHaveTextContent("does not mean no competitors exist");

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));

    await waitFor(() => expect(mocks.discoverCompetitorsAction).toHaveBeenCalledTimes(2));
    const rivalSuggestion = await screen.findByRole("button", { name: "Rival" });
    expect(rivalSuggestion).toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "Rival" })).not.toBeInTheDocument();
    fireEvent.click(rivalSuggestion);
    expect(await screen.findByRole("cell", { name: "Rival" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rival" })).not.toBeInTheDocument();
  });

  it("preserves an unselected manually added competitor when automatic discovery succeeds", async () => {
    let resolveSearch!: (result: ReturnType<typeof searchResult>) => void;
    const storageKey = "oxenn:guided-brand-onboarding:v2:user-1";
    window.localStorage.setItem(storageKey, JSON.stringify({
      version: 2,
      expiresAt: Date.now() + 60_000,
      data: {
        organizationType: "brand",
        websiteUrl: "https://brand.com",
        brandName: "Example Brand",
        businessSector: "technology_software",
        aliases: [],
        aliasInput: "",
        marketScope: "global",
        country: "Germany",
        marketCity: "",
        marketRegion: "",
        primaryLanguage: "en",
        competitorSearchKey: null,
        competitorSearchOutcome: null,
        competitors: [{
          domain: null,
          name: "Manual Rival",
          url: null,
          title: "Manual Rival",
          description: "",
          provider: "manual",
          rank: 0,
          evidenceQuery: "Manually added by the user",
          manuallyAdded: true,
          selected: false,
        }],
      },
    }));
    mocks.discoverCompetitorsAction.mockImplementationOnce(() => new Promise((resolve) => {
      resolveSearch = resolve;
    }));

    render(<GuidedBrandOnboarding />);
    await advanceToCompetitors("en");

    resolveSearch(searchResult([{
      domain: "automatic-rival.com",
      name: "Automatic Rival",
      url: "https://automatic-rival.com",
      title: "Automatic Rival",
      description: "An automatically discovered competitor",
      provider: "brave",
      rank: 1,
      evidenceQuery: "Example Brand competitors",
      manuallyAdded: false,
    }]));

    expect(await screen.findByRole("button", { name: "Automatic Rival" })).toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "Automatic Rival" })).not.toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
      expect(saved?.data?.competitors).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: "Manual Rival", manuallyAdded: true, selected: false }),
      ]));
    });
  });

  it("does not represent a provider failure as a valid zero-result search", async () => {
    mocks.discoverCompetitorsAction.mockResolvedValueOnce({
      success: false,
      code: "SEARCH_UNAVAILABLE",
    });

    render(<GuidedBrandOnboarding />);
    await advanceToCompetitors("en");

    expect(await screen.findByRole("alert")).toHaveTextContent("does not mean no competitors exist");
    expect(screen.queryByText(/No competitor suggestions were found/)).not.toBeInTheDocument();
  });
});
