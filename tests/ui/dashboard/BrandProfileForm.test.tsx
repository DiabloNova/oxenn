import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const theme = vi.hoisted(() => ({ language: "en", direction: "ltr" }));
const brandActions = vi.hoisted(() => ({
  getBrandProfileAction: vi.fn(),
  saveBrandProfileAction: vi.fn(),
}));

vi.mock("@/components/ThemeProvider", () => ({ useTheme: () => theme }));
vi.mock("@/app/actions/brand-profile", () => brandActions);

import { BrandProfileForm } from "@/components/features/dashboard/BrandProfileForm";
import type {
  BrandProfileFields,
  BrandProfileLoadResult,
  BrandProfileSnapshot,
} from "@/features/brand-profile/contracts";

const workspaceWebsite = {
  id: "website-1",
  url: "https://oxenn.example",
  domain: "oxenn.example",
};

function profileFields(overrides: Partial<BrandProfileFields> = {}): BrandProfileFields {
  return {
    brandName: "",
    aliases: [],
    industry: "",
    originCountry: "",
    marketScope: "",
    targetMarkets: "",
    primaryLanguage: "",
    additionalLanguages: "",
    offerName: "",
    offerType: "",
    offerDescription: "",
    valueProposition: "",
    differentiators: "",
    customerGroups: "",
    customerNeeds: "",
    purchaseCriteria: "",
    competitors: "",
    competitorUrls: "",
    brandTone: "",
    brandVoice: "",
    keyMessages: "",
    wordsToUse: "",
    wordsToAvoid: "",
    supportingEvidence: "",
    informationGaps: "",
    ...overrides,
  };
}

function emptyProfile(): Extract<BrandProfileLoadResult, { success: true }> {
  return {
    success: true,
    status: "empty",
    canEdit: true,
    website: workspaceWebsite,
    brands: [],
  };
}

function savedProfile(overrides: Partial<BrandProfileFields> = {}): BrandProfileSnapshot {
  return {
    id: "brand-1",
    version: 4,
    updatedAt: "2026-11-30T17:00:00.000Z",
    savedAt: "2026-11-30T17:00:00.000Z",
    sourceStatus: "structured",
    values: {
      ...profileFields({
        brandName: "Oxenn",
        industry: "Software",
        originCountry: "Germany",
        marketScope: "global",
        primaryLanguage: "en",
        ...overrides,
      }),
      website: workspaceWebsite.url,
    },
    reviewedSections: ["identity"],
  };
}

function readyProfile(
  profile: BrandProfileSnapshot = savedProfile(),
  canEdit = true,
): Extract<BrandProfileLoadResult, { success: true }> {
  return {
    success: true,
    status: "ready",
    canEdit,
    website: workspaceWebsite,
    brands: [{ id: profile.id, name: profile.values.brandName, version: profile.version }],
    profile,
  };
}

function fillRequiredFields(brandName = "Oxenn") {
  fireEvent.change(screen.getByLabelText(/Primary brand name/), {
    target: { value: brandName },
  });
  fireEvent.change(screen.getByLabelText(/Country of establishment or primary base/), {
    target: { value: "Germany" },
  });

  fireEvent.click(screen.getByRole("button", { name: "Next section" }));
  fireEvent.change(screen.getByLabelText(/Target market scope/), {
    target: { value: "global" },
  });
  fireEvent.change(screen.getByLabelText(/Primary brand language/), {
    target: { value: "en" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
}

describe("BrandProfileForm structured profile lifecycle", () => {
  beforeEach(() => {
    theme.language = "en";
    theme.direction = "ltr";
    brandActions.getBrandProfileAction.mockReset().mockResolvedValue(emptyProfile());
    brandActions.saveBrandProfileAction.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("loads the saved Brand profile from the active Workspace", async () => {
    brandActions.getBrandProfileAction.mockResolvedValueOnce(readyProfile());

    render(<BrandProfileForm />);

    expect(await screen.findByDisplayValue("Oxenn")).toBeInTheDocument();
    expect(screen.getByDisplayValue("https://oxenn.example")).toHaveAttribute("readOnly");
    expect(screen.getByText("Saved version 4")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", {
      name: /I have reviewed this section and confirm its current information/,
    })).toBeChecked();
    expect(brandActions.getBrandProfileAction).toHaveBeenCalledWith();
  });

  it("saves a structured profile with the user's explicit section confirmation", async () => {
    const saved = savedProfile({
      brandName: "Oxenn",
      originCountry: "Germany",
      marketScope: "global",
      primaryLanguage: "en",
    });
    brandActions.saveBrandProfileAction.mockResolvedValueOnce({
      success: true,
      profile: { ...saved, version: 1, reviewedSections: ["identity"] },
    });

    render(<BrandProfileForm />);
    await screen.findByText("No Brand profile saved yet");

    fillRequiredFields();
    fireEvent.click(screen.getByRole("checkbox", {
      name: /I have reviewed this section and confirm its current information/,
    }));
    fireEvent.click(screen.getByRole("button", { name: "Save Brand profile" }));

    await screen.findByText("The Brand profile was saved. Your section review confirmations were recorded.");

    expect(brandActions.saveBrandProfileAction).toHaveBeenCalledTimes(1);
    const payload = brandActions.saveBrandProfileAction.mock.calls[0][0];
    expect(payload.brandId).toBeNull();
    expect(payload.expectedVersion).toBeNull();
    expect(payload.values.brandName).toBe("Oxenn");
    expect(payload.values.originCountry).toBe("Germany");
    expect(payload.values.marketScope).toBe("global");
    expect(payload.values.primaryLanguage).toBe("en");
    expect(payload.values).not.toHaveProperty("website");
    expect(payload.reviewedSections).toEqual(["identity"]);
    expect(screen.getByText("Saved version 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Brand profile" })).toBeDisabled();
  });

  it("preserves saved review state when the user discards an unsaved edit", async () => {
    brandActions.getBrandProfileAction.mockResolvedValueOnce(readyProfile());

    render(<BrandProfileForm />);
    await screen.findByDisplayValue("Oxenn");

    fireEvent.change(screen.getByLabelText(/Industry or category/), {
      target: { value: "New industry" },
    });

    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", {
      name: /I have reviewed this section and confirm its current information/,
    })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Reload saved" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));

    expect(screen.getByDisplayValue("Software")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", {
      name: /I have reviewed this section and confirm its current information/,
    })).toBeChecked();
    expect(screen.getByText("Saved version 4")).toBeInTheDocument();
  });

  it("keeps the user's draft when the server reports an optimistic-lock conflict", async () => {
    brandActions.getBrandProfileAction.mockResolvedValueOnce(readyProfile());
    brandActions.saveBrandProfileAction.mockResolvedValueOnce({
      success: false,
      code: "VERSION_CONFLICT",
      currentVersion: 5,
      message: "This Brand profile was changed elsewhere. Your draft has been kept; reload the saved profile before applying further changes.",
    });

    render(<BrandProfileForm />);
    await screen.findByDisplayValue("Oxenn");

    fireEvent.change(screen.getByLabelText(/Primary brand name/), {
      target: { value: "Oxenn Draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Brand profile" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("changed elsewhere");
    expect(screen.getByDisplayValue("Oxenn Draft")).toBeInTheDocument();
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
  });

  it("does not allow a viewer to edit any profile field or upload supporting files", async () => {
    brandActions.getBrandProfileAction.mockResolvedValueOnce(readyProfile(savedProfile(), false));

    render(<BrandProfileForm />);
    await screen.findByDisplayValue("Oxenn");

    expect(screen.getByLabelText(/Primary brand name/)).toBeDisabled();
    for (let index = 0; index < 6; index += 1) {
      fireEvent.click(screen.getByRole("button", { name: "Next section" }));
    }
    expect(screen.getByLabelText(/Choose text files/)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save Brand profile" })).toBeDisabled();
    expect(screen.getByText("Your access is read-only. A Workspace administrator is required to edit this profile.")).toBeInTheDocument();
  });

  it("keeps the Brand selector available after a profile is loaded and switches to the selected Brand", async () => {
    const secondProfile = {
      ...savedProfile(),
      id: "brand-2",
      version: 2,
      values: { ...savedProfile().values, brandName: "Oxenn Labs" },
    };
    brandActions.getBrandProfileAction
      .mockResolvedValueOnce({
        ...readyProfile(),
        brands: [
          { id: "brand-1", name: "Oxenn", version: 4 },
          { id: "brand-2", name: "Oxenn Labs", version: 2 },
        ],
      })
      .mockResolvedValueOnce(readyProfile(secondProfile));

    render(<BrandProfileForm />);
    const brandNameField = await screen.findByLabelText(/Primary brand name/);
    expect(brandNameField).toHaveValue("Oxenn");

    const selector = screen.getByRole("combobox", { name: /Choose the Brand to manage/ });
    expect(selector).toHaveValue("brand-1");

    fireEvent.change(selector, { target: { value: "brand-2" } });

    expect(await screen.findByLabelText(/Primary brand name/)).toHaveValue("Oxenn Labs");
    expect(brandActions.getBrandProfileAction).toHaveBeenLastCalledWith("brand-2");
  });

  it("does not discard an unsaved draft when the user cancels a Brand switch", async () => {
    const confirmMock = vi.fn().mockReturnValue(false);
    vi.stubGlobal("confirm", confirmMock);
    brandActions.getBrandProfileAction.mockResolvedValueOnce({
      ...readyProfile(),
      brands: [
        { id: "brand-1", name: "Oxenn", version: 4 },
        { id: "brand-2", name: "Oxenn Labs", version: 2 },
      ],
    });

    render(<BrandProfileForm />);
    const brandNameField = await screen.findByLabelText(/Primary brand name/);
    expect(brandNameField).toHaveValue("Oxenn");
    fireEvent.change(screen.getByLabelText(/Industry or category/), {
      target: { value: "Unsaved industry" },
    });

    const selector = screen.getByRole("combobox", { name: /Choose the Brand to manage/ });
    fireEvent.change(selector, { target: { value: "brand-2" } });

    expect(confirmMock).toHaveBeenCalledOnce();
    expect(brandActions.getBrandProfileAction).toHaveBeenCalledOnce();
    expect(selector).toHaveValue("brand-1");
    expect(screen.getByDisplayValue("Unsaved industry")).toBeInTheDocument();
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
  });

  it("requires explicit selection when a Workspace contains multiple Brands", async () => {
    brandActions.getBrandProfileAction
      .mockResolvedValueOnce({
        success: true,
        status: "brand-selection-required",
        canEdit: true,
        website: workspaceWebsite,
        brands: [
          { id: "brand-1", name: "Oxenn", version: 1 },
          { id: "brand-2", name: "Oxenn Labs", version: 2 },
        ],
        message: "Select a Brand.",
      })
      .mockResolvedValueOnce(readyProfile({
        ...savedProfile(),
        id: "brand-2",
        version: 2,
        values: { ...savedProfile().values, brandName: "Oxenn Labs" },
      }));

    render(<BrandProfileForm />);
    expect(await screen.findByText(/Choose which Brand profile you want to manage/)).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: /Choose the Brand to manage/ }), { target: { value: "brand-2" } });

    expect(await screen.findByLabelText(/Primary brand name/)).toHaveValue("Oxenn Labs");
    expect(brandActions.getBrandProfileAction).toHaveBeenLastCalledWith("brand-2");
  });
});
