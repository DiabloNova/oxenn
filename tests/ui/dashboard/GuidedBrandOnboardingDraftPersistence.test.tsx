import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => ({
  userId: "user-a" as string | null,
  language: "en" as "en" | "fa",
  refreshSession: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  getConfirmedBrandReadinessAction: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/components/ThemeProvider", () => ({
  useTheme: () => ({ language: state.language, direction: state.language === "fa" ? "rtl" : "ltr" }),
}));
vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    session: { user: state.userId ? { id: state.userId } : null },
    refreshSession: state.refreshSession,
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/en/dashboard/onboarding",
  useRouter: () => ({ push: state.push, replace: state.replace, refresh: state.refresh }),
}));
vi.mock("@/app/actions/brand-onboarding", () => ({
  completeBrandOnboardingAction: vi.fn(),
}));
vi.mock("@/app/actions/brand-readiness", () => ({
  confirmBrandReadinessAction: vi.fn(),
  getConfirmedBrandReadinessAction: state.getConfirmedBrandReadinessAction,
}));

import { GuidedBrandOnboarding } from "@/components/features/dashboard/GuidedBrandOnboarding";

const fallbackDraft = {
  organizationType: "brand" as const,
  websiteUrl: "",
  brandName: "",
  businessSector: "" as const,
  aliases: [] as string[],
  aliasInput: "",
  marketScope: "global" as const,
  country: "",
  marketCity: "",
  marketRegion: "",
  primaryLanguage: "en" as const,
  competitors: [],
  competitorSearchKey: null,
  competitorSearchOutcome: null,
};

const originalStorageDescriptor = Object.getOwnPropertyDescriptor(window, "localStorage");

const createStorage = (initialEntries: Array<[string, string]> = []) => {
  const entries = new Map(initialEntries);
  const storage = {
    get length() { return entries.size; },
    key: (index: number) => [...entries.keys()][index] ?? null,
    getItem: vi.fn((key: string) => entries.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { entries.set(key, value); }),
    removeItem: vi.fn((key: string) => { entries.delete(key); }),
  };
  Object.defineProperty(window, "localStorage", { configurable: true, value: storage as unknown as Storage });
  return { storage, entries };
};

const storageKey = (userId: string) => `oxenn:guided-brand-onboarding:v2:${encodeURIComponent(userId)}`;

describe("GuidedBrandOnboarding draft restoration lifecycle", () => {
  afterEach(() => {
    cleanup();
    if (originalStorageDescriptor) {
      Object.defineProperty(window, "localStorage", originalStorageDescriptor);
    } else {
      Reflect.deleteProperty(window, "localStorage");
    }
    state.userId = "user-a";
    state.language = "en";
    vi.clearAllMocks();
    state.getConfirmedBrandReadinessAction.mockReset().mockResolvedValue(null);
  });

  it("does not overwrite an existing draft or autosave defaults after the storage read fails", async () => {
    const key = storageKey("user-a");
    const originalDraft = JSON.stringify({
      version: 2,
      expiresAt: Date.now() + 60_000,
      data: { ...fallbackDraft, brandName: "Saved before storage failure" },
    });
    const { storage, entries } = createStorage([[key, originalDraft]]);
    vi.mocked(storage.getItem).mockImplementation(() => {
      throw new Error("Storage access is temporarily unavailable");
    });

    render(<GuidedBrandOnboarding />);

    expect(await screen.findByText("What type of organization are you setting up?")).toBeInTheDocument();
    expect(storage.getItem).toHaveBeenCalledWith(key);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(entries.get(key)).toBe(originalDraft);
  });

  it("restores and preserves a valid saved draft after a successful read", async () => {
    const key = storageKey("user-a");
    const savedDraft = {
      ...fallbackDraft,
      websiteUrl: "https://brand.com",
      brandName: "Saved brand",
      aliases: ["Saved alias"],
      country: "Netherlands",
    };
    const raw = JSON.stringify({ version: 2, expiresAt: Date.now() + 60_000, data: savedDraft });
    const { storage } = createStorage([[key, raw]]);

    render(<GuidedBrandOnboarding />);

    await waitFor(() => expect(storage.setItem).toHaveBeenCalledWith(key, expect.any(String)));
    const persisted = JSON.parse(storage.setItem.mock.calls.at(-1)?.[1] ?? "{}");
    expect(persisted.data).toMatchObject(savedDraft);
  });

  it("recovers the last confirmed account snapshot when this browser has no draft", async () => {
    const key = storageKey("user-a");
    const confirmedAt = "2027-01-01T09:00:00.000Z";
    state.getConfirmedBrandReadinessAction.mockResolvedValue({
      version: 4,
      confirmedAt,
      data: {
        organizationType: "brand", websiteUrl: "https://brand.com", brandName: "Confirmed account brand",
        businessSector: "technology_software", aliases: ["Saved alias"], marketScope: "global",
        country: "Germany", marketCity: "", marketRegion: "", primaryLanguage: "en",
        competitors: ["A", "B", "C"].map((name) => ({
          domain: null, name, url: null, title: name, description: "", provider: "manual",
          rank: 0, evidenceQuery: "Manually added by the user", manuallyAdded: true, selected: true,
        })),
      },
    });
    const { storage, entries } = createStorage();

    render(<GuidedBrandOnboarding />);

    await waitFor(() => expect(state.getConfirmedBrandReadinessAction).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(storage.setItem).toHaveBeenCalledWith(key, expect.any(String)));
    const restored = JSON.parse(entries.get(key) ?? "{}");
    expect(restored.data).toMatchObject({ brandName: "Confirmed account brand", country: "Germany" });
    expect(restored.data.competitors).toHaveLength(3);
    expect(restored.confirmation).toEqual({ version: 4, confirmedAt });
  });

  it("initializes and autosaves normally when the successful storage read returns null", async () => {
    const key = storageKey("user-a");
    const { storage, entries } = createStorage();

    render(<GuidedBrandOnboarding />);

    await waitFor(() => expect(storage.setItem).toHaveBeenCalledWith(key, expect.any(String)));
    expect(JSON.parse(entries.get(key) ?? "{}").data).toEqual(fallbackDraft);
  });

  it("cleans up an expired draft only after reading it successfully, then initializes defaults", async () => {
    const key = storageKey("user-a");
    const expired = JSON.stringify({
      version: 2,
      expiresAt: Date.now() - 60_000,
      data: { ...fallbackDraft, brandName: "Expired brand" },
    });
    const { storage, entries } = createStorage([[key, expired]]);

    render(<GuidedBrandOnboarding />);

    await waitFor(() => expect(storage.removeItem).toHaveBeenCalledWith(key));
    await waitFor(() => expect(storage.setItem).toHaveBeenCalledWith(key, expect.any(String)));
    expect(JSON.parse(entries.get(key) ?? "{}").data).toEqual(fallbackDraft);
  });

  it("does not reuse one user's restoration authorization for another user's storage key", async () => {
    const keyA = storageKey("user-a");
    const keyB = storageKey("user-b");
    const savedA = JSON.stringify({
      version: 2,
      expiresAt: Date.now() + 60_000,
      data: { ...fallbackDraft, brandName: "User A draft" },
    });
    const savedB = JSON.stringify({
      version: 2,
      expiresAt: Date.now() + 60_000,
      data: { ...fallbackDraft, brandName: "User B draft" },
    });
    const { storage, entries } = createStorage([[keyA, savedA], [keyB, savedB]]);
    vi.mocked(storage.getItem).mockImplementation((key: string) => {
      if (key === keyB) throw new Error("User B storage read failed");
      return entries.get(key) ?? null;
    });

    const view = render(<GuidedBrandOnboarding />);
    await waitFor(() => expect(storage.setItem).toHaveBeenCalledWith(keyA, expect.any(String)));
    storage.setItem.mockClear();

    state.userId = "user-b";
    view.rerender(<GuidedBrandOnboarding />);

    await waitFor(() => expect(storage.getItem).toHaveBeenCalledWith(keyB));
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(entries.get(keyB)).toBe(savedB);
  });

  it("preserves in-progress edits when the language changes after a successful draft restore", async () => {
    const key = storageKey("user-a");
    const savedDraft = {
      ...fallbackDraft,
      websiteUrl: "https://brand.com",
      brandName: "Saved brand",
    };
    const raw = JSON.stringify({ version: 2, expiresAt: Date.now() + 60_000, data: savedDraft });
    const { storage } = createStorage([[key, raw]]);
    const view = render(<GuidedBrandOnboarding />);

    expect(await screen.findByText("What type of organization are you setting up?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    const brandNameInput = screen.getAllByRole("textbox")[0] as HTMLInputElement;
    fireEvent.change(brandNameInput, { target: { value: "Edited during onboarding" } });

    await waitFor(() => {
      expect(storage.setItem.mock.calls.at(-1)?.[1]).toContain("Edited during onboarding");
    });
    expect(storage.getItem).toHaveBeenCalled();
    const readsBeforeLanguageChange = storage.getItem.mock.calls.length;

    state.language = "fa";
    view.rerender(<GuidedBrandOnboarding />);

    expect(screen.getAllByRole("textbox")[0]).toHaveValue("Edited during onboarding");
    expect(storage.getItem).toHaveBeenCalledTimes(readsBeforeLanguageChange);
    await waitFor(() => {
      expect(storage.setItem.mock.calls.at(-1)?.[1]).toContain("Edited during onboarding");
    });
  });

  it("preserves in-progress edits after a language change when the initial storage read is unavailable", async () => {
    const key = storageKey("user-a");
    const { storage } = createStorage();
    vi.mocked(storage.getItem).mockImplementation(() => {
      throw new Error("Storage access is temporarily unavailable");
    });
    const view = render(<GuidedBrandOnboarding />);

    expect(await screen.findByText("What type of organization are you setting up?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByPlaceholderText("https://example.com"), {
      target: { value: "https://brand.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    const brandNameInput = screen.getAllByRole("textbox")[0] as HTMLInputElement;
    fireEvent.change(brandNameInput, { target: { value: "Unsaved in-memory edit" } });

    state.language = "fa";
    view.rerender(<GuidedBrandOnboarding />);

    expect(screen.getAllByRole("textbox")[0]).toHaveValue("Unsaved in-memory edit");
    expect(storage.getItem).toHaveBeenCalledTimes(1);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalledWith(key);
  });


  it("uses the latest language when a different user's draft key is restored", async () => {
    const keyA = storageKey("user-a");
    const keyB = storageKey("user-b");
    const { storage, entries } = createStorage();
    const view = render(<GuidedBrandOnboarding />);

    await waitFor(() => expect(storage.setItem).toHaveBeenCalledWith(keyA, expect.any(String)));

    state.language = "fa";
    view.rerender(<GuidedBrandOnboarding />);

    state.userId = "user-b";
    view.rerender(<GuidedBrandOnboarding />);

    await waitFor(() => expect(storage.getItem).toHaveBeenCalledWith(keyB));
    await waitFor(() => {
      expect(JSON.parse(entries.get(keyB) ?? "{}").data?.primaryLanguage).toBe("fa");
    });
  });

});
