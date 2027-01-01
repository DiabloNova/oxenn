"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Globe2, Plus, X } from "lucide-react";
import { getDomain } from "tldts";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";
import type { BrandOnboardingInput } from "@/app/actions/brand-onboarding";
import { discoverCompetitorsAction } from "@/app/actions/competitor-discovery";
import type { CompetitorSearchCandidate } from "@/features/ai-intelligence/services/competitor-search-service";
import { normalizeWebsiteUrl } from "@/core/utils/website-url";
import { BUSINESS_SECTORS, isBusinessSector, type BusinessSector } from "@/config/business-sectors";

type MarketScope = BrandOnboardingInput["marketScope"];
type OrganizationType = "brand" | "agency";
type OnboardingCompetitor = {
  domain: string | null;
  name: string;
  url: string | null;
  title: string;
  description: string;
  provider: CompetitorSearchCandidate["provider"] | "manual";
  rank: number;
  evidenceQuery: string;
  manuallyAdded: boolean;
  selected: boolean;
};

function competitorKey(candidate: Pick<OnboardingCompetitor, "domain" | "name">): string {
  return candidate.domain ?? `manual:${candidate.name.trim().toLocaleLowerCase()}`;
}

type Draft = {
  organizationType: OrganizationType;
  websiteUrl: string;
  brandName: string;
  businessSector: BusinessSector | "";
  aliases: string[];
  aliasInput: string;
  marketScope: MarketScope;
  country: string;
  marketCity: string;
  marketRegion: string;
  primaryLanguage: BrandOnboardingInput["primaryLanguage"];
  competitors: OnboardingCompetitor[];
  competitorSearchKey: string | null;
  competitorSearchOutcome: "found" | "none" | null;
};

const LEGACY_STORAGE_KEY = "oxenn:guided-brand-onboarding:v1";
const STORAGE_KEY_PREFIX = "oxenn:guided-brand-onboarding:v2:";
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SUPPORTED_MARKET_SCOPES: readonly MarketScope[] = [
  "global",
  "primary_plus_international",
  "countrywide",
  "regional",
  "local",
];
const SUPPORTED_LANGUAGES: readonly BrandOnboardingInput["primaryLanguage"][] = [
  "fa", "en", "ar", "de", "fr", "es", "tr", "other",
];

type StoredDraftEnvelope = {
  version: 2;
  expiresAt: number;
  data: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function createDefaultDraft(language: string): Draft {
  return {
    organizationType: "brand",
    websiteUrl: "",
    brandName: "",
    businessSector: "",
    aliases: [],
    aliasInput: "",
    marketScope: "global",
    country: "",
    marketCity: "",
    marketRegion: "",
    primaryLanguage: language === "fa" ? "fa" : "en",
    competitors: [],
    competitorSearchKey: null,
    competitorSearchOutcome: null,
  };
}

/** Match the server-side country constraints before submitting the form. */
export function isValidCountryName(value: string): boolean {
  const country = value.trim();
  return country.length >= 2 && country.length <= 120;
}

function hasValidMarketLocation(draft: Pick<Draft, "marketScope" | "marketCity" | "marketRegion">): boolean {
  if (draft.marketScope === "local") {
    return draft.marketCity.trim().length >= 2 && draft.marketRegion.trim().length >= 2;
  }
  if (draft.marketScope === "regional") return draft.marketRegion.trim().length >= 2;
  return true;
}

function normalizeCompetitorName(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

/** Export a complete onboarding draft for a user-controlled backup. */
export function serializeOnboardingDraft(draft: Draft): string {
  return JSON.stringify({
    format: "oxenn-guided-brand-onboarding",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: draft,
  }, null, 2);
}

/** A draft is private to one authenticated account; no shared v1 key is read. */
export function getOnboardingDraftStorageKey(userId: string): string {
  return `${STORAGE_KEY_PREFIX}${encodeURIComponent(userId)}`;
}

function canonicalWebsiteDomain(value: string): string | null {
  const normalized = normalizeWebsiteUrl(value);
  return normalized ? (getDomain(normalized.domain) ?? normalized.domain) : null;
}

function restoreCompetitorDrafts(value: unknown): OnboardingCompetitor[] {
  if (!Array.isArray(value)) return [];
  const restored = value.flatMap((entry): OnboardingCompetitor[] => {
    if (!isRecord(entry)) return [];
    const normalizedUrl = typeof entry.url === "string" ? normalizeWebsiteUrl(entry.url) : null;
    const domain = typeof entry.domain === "string" && entry.domain.trim() ? entry.domain : null;
    const isManual = entry.provider === "manual" && entry.manuallyAdded === true;
    const hasValidWebsite = Boolean(
      normalizedUrl && domain && canonicalWebsiteDomain(normalizedUrl.normalizedUrl) === domain,
    );
    const manualWithoutWebsite = isManual &&
      (entry.domain === null || entry.domain === "") &&
      (entry.url === null || entry.url === "");
    if (
      typeof entry.name !== "string" || !entry.name.trim() || entry.name.length > 160 ||
      typeof entry.title !== "string" || typeof entry.description !== "string" ||
      typeof entry.evidenceQuery !== "string" ||
      typeof entry.manuallyAdded !== "boolean" || typeof entry.selected !== "boolean" ||
      typeof entry.rank !== "number" || !Number.isFinite(entry.rank) ||
      !(entry.provider === "brave" || entry.provider === "tavily" || entry.provider === "exa" || isManual) ||
      (!hasValidWebsite && !manualWithoutWebsite) ||
      (!isManual && !hasValidWebsite)
    ) return [];
    const safeSourceUrl = hasValidWebsite && normalizedUrl
      ? new URL(normalizedUrl.normalizedUrl)
      : null;
    if (safeSourceUrl) {
      safeSourceUrl.search = "";
      safeSourceUrl.hash = "";
    }
    return [{
      domain: hasValidWebsite ? domain : null,
      name: entry.name.trim().slice(0, 160),
      url: safeSourceUrl?.toString() ?? null,
      title: entry.title.slice(0, 240),
      description: entry.description.slice(0, 500),
      provider: entry.provider as OnboardingCompetitor["provider"],
      rank: entry.rank,
      evidenceQuery: entry.evidenceQuery.slice(0, 600),
      manuallyAdded: entry.manuallyAdded,
      selected: entry.selected,
    }];
  });
  const selected = restored
    .filter((candidate) => candidate.selected || candidate.manuallyAdded)
    .slice(0, 6)
    .map((candidate) => ({ ...candidate, selected: true }));
  const selectedKeys = new Set(selected.map(competitorKey));
  const suggestionKeys = new Set<string>();
  const suggestions = restored
    .filter((candidate) => {
      const key = competitorKey(candidate);
      if (candidate.manuallyAdded || selectedKeys.has(key) || suggestionKeys.has(key)) return false;
      suggestionKeys.add(key);
      return true;
    })
    .slice(0, 6)
    .map((candidate) => ({ ...candidate, selected: false }));
  return [...selected, ...suggestions];
}

/** Validate every persisted field independently; malformed values fall back safely. */
export function restoreOnboardingDraft(
  raw: string,
  fallback: Draft,
  now = Date.now(),
): Draft | null {
  try {
    const envelope: unknown = JSON.parse(raw);
    if (
      !isRecord(envelope) ||
      envelope.version !== 2 ||
      typeof envelope.expiresAt !== "number" ||
      !Number.isFinite(envelope.expiresAt) ||
      envelope.expiresAt <= now ||
      !isRecord(envelope.data)
    ) {
      return null;
    }

    const saved = envelope.data;
    const aliases = Array.isArray(saved.aliases)
      ? saved.aliases
          .filter((value): value is string => typeof value === "string")
          .map((value) => value.trim())
          .filter((value) => value.length > 0 && value.length <= 120)
          .slice(0, 20)
      : fallback.aliases;
    const competitors = restoreCompetitorDrafts(saved.competitors);

    return {
      organizationType:
        saved.organizationType === "brand" || saved.organizationType === "agency"
          ? saved.organizationType
          : fallback.organizationType,
      websiteUrl:
        typeof saved.websiteUrl === "string" &&
        saved.websiteUrl.length <= 2048 &&
        (!saved.websiteUrl.trim() || validWebsiteUrl(saved.websiteUrl))
          ? saved.websiteUrl
          : fallback.websiteUrl,
      brandName:
        typeof saved.brandName === "string" &&
        saved.brandName.trim().length > 0 &&
        saved.brandName.length <= 160
          ? saved.brandName
          : fallback.brandName,
      businessSector: isBusinessSector(saved.businessSector) ? saved.businessSector : fallback.businessSector,
      aliases,
      aliasInput:
        typeof saved.aliasInput === "string" && saved.aliasInput.length <= 120
          ? saved.aliasInput
          : fallback.aliasInput,
      marketScope:
        typeof saved.marketScope === "string" &&
        SUPPORTED_MARKET_SCOPES.includes(saved.marketScope as MarketScope)
          ? (saved.marketScope as MarketScope)
          : fallback.marketScope,
      country:
        typeof saved.country === "string" &&
        saved.country.trim().length >= 2 &&
        saved.country.length <= 120
          ? saved.country
          : fallback.country,
      marketCity:
        typeof saved.marketCity === "string" && saved.marketCity.length <= 120
          ? saved.marketCity
          : fallback.marketCity,
      marketRegion:
        typeof saved.marketRegion === "string" && saved.marketRegion.length <= 120
          ? saved.marketRegion
          : fallback.marketRegion,
      primaryLanguage:
        typeof saved.primaryLanguage === "string" &&
        SUPPORTED_LANGUAGES.includes(saved.primaryLanguage as BrandOnboardingInput["primaryLanguage"])
          ? (saved.primaryLanguage as BrandOnboardingInput["primaryLanguage"])
          : fallback.primaryLanguage,
      competitors,
      competitorSearchKey:
        typeof saved.competitorSearchKey === "string" && saved.competitorSearchKey.length <= 8192
          ? saved.competitorSearchKey
          : null,
      competitorSearchOutcome:
        saved.competitorSearchOutcome === "found" || saved.competitorSearchOutcome === "none"
          ? saved.competitorSearchOutcome
          : null,
    };
  } catch {
    return null;
  }
}

/**
 * Restore the current user's draft independently from best-effort legacy cleanup.
 * A storage read failure is not evidence that the saved draft is invalid.
 */
export type OnboardingDraftRestorationStatus = "restored" | "empty" | "invalid" | "unavailable";

export type OnboardingDraftRestorationResult = {
  status: OnboardingDraftRestorationStatus;
  draft: Draft;
};

/**
 * Restore the current user's draft independently from best-effort legacy cleanup.
 * A storage read failure is not evidence that the saved draft is invalid.
 */
export function restoreOnboardingDraftFromStorageResult(
  storage: Pick<Storage, "length" | "key" | "getItem" | "removeItem">,
  draftStorageKey: string,
  fallback: Draft,
): OnboardingDraftRestorationResult {
  // Legacy data has no safely attributable owner; cleanup must never block draft recovery.
  try {
    storage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Best-effort cleanup only.
  }

  // Remove obsolete per-user verification keys independently so one failure
  // does not prevent either later cleanup attempts or draft recovery.
  try {
    const verificationKeyPrefix = `${draftStorageKey}:domain-verification:`;
    for (let index = storage.length - 1; index >= 0; index -= 1) {
      let key: string | null;
      try {
        key = storage.key(index);
      } catch {
        break;
      }
      if (key?.startsWith(verificationKeyPrefix)) {
        try {
          storage.removeItem(key);
        } catch {
          // Best-effort cleanup only.
        }
      }
    }
  } catch {
    // Storage enumeration is best-effort; continue to the draft read.
  }

  let raw: string | null;
  try {
    raw = storage.getItem(draftStorageKey);
  } catch {
    // An inaccessible draft is not an invalid draft. Never delete it here.
    return { status: "unavailable", draft: fallback };
  }

  if (raw === null) return { status: "empty", draft: fallback };

  const restored = restoreOnboardingDraft(raw, fallback);
  if (restored) return { status: "restored", draft: restored };

  // Delete only after a successful read proves the stored envelope is invalid.
  try {
    storage.removeItem(draftStorageKey);
  } catch {
    // Best-effort cleanup only; the invalid value will be rejected again next time.
  }
  return { status: "invalid", draft: fallback };
}

/**
 * Preserve the original helper contract for existing call sites.
 */
export function restoreOnboardingDraftFromStorage(
  storage: Pick<Storage, "length" | "key" | "getItem" | "removeItem">,
  draftStorageKey: string,
  fallback: Draft,
): Draft {
  return restoreOnboardingDraftFromStorageResult(storage, draftStorageKey, fallback).draft;
}

const marketOptions: Array<{ value: MarketScope; fa: string; en: string; detailFa: string; detailEn: string }> = [
  { value: "local", fa: "محلی", en: "Local", detailFa: "فعالیت در یک شهر یا محدوده محلی مشخص.", detailEn: "Operating in one city or a defined local area." },
  { value: "regional", fa: "منطقه‌ای", en: "Regional", detailFa: "فعالیت در یک منطقه، استان یا بخش مشخص.", detailEn: "Operating in a defined region, province or area." },
  { value: "countrywide", fa: "کشوری", en: "Countrywide", detailFa: "فعالیت در تمام نقاط یک کشور.", detailEn: "Operating throughout one country." },
  { value: "primary_plus_international", fa: "بازار اصلی + مشتریان بین‌المللی", en: "Primary + international", detailFa: "بازار داخلی قوی در کنار مشتریان بین‌المللی.", detailEn: "A strong home market alongside international customers." },
  { value: "global", fa: "جهانی", en: "Global", detailFa: "مشتریانی از سراسر دنیا، بدون یک بازار اصلی.", detailEn: "Customers worldwide, without one primary market." },
];

const languages = [
  { value: "fa", fa: "فارسی", en: "Persian" },
  { value: "en", fa: "انگلیسی", en: "English" },
  { value: "ar", fa: "عربی", en: "Arabic" },
  { value: "de", fa: "آلمانی", en: "German" },
  { value: "fr", fa: "فرانسوی", en: "French" },
  { value: "es", fa: "اسپانیایی", en: "Spanish" },
  { value: "tr", fa: "ترکی", en: "Turkish" },
  { value: "other", fa: "سایر", en: "Other" },
];

function suggestedNameFromUrl(value: string): string {
  const normalized = normalizeWebsiteUrl(value);
  return normalized?.domain.split(".")[0] ?? "";
}

function validWebsiteUrl(value: string): boolean {
  return normalizeWebsiteUrl(value) !== null;
}

export function GuidedBrandOnboarding() {
  const { language, direction } = useTheme();
  const { session } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const userId = session.user?.id ?? null;
  const draftStorageKey = userId ? getOnboardingDraftStorageKey(userId) : null;
  const routeLocale = pathname.split("/")[1] === "fa" ? "fa" : "en";
  const isFa = language === "fa";
  const [step, setStep] = useState(0);
  const [restoration, setRestoration] = useState<{
    userId: string;
    storageKey: string;
    status: OnboardingDraftRestorationStatus;
  } | null>(null);
  const [error, setError] = useState("");
  const [competitorSearchBusy, setCompetitorSearchBusy] = useState(false);
  const [competitorSearchError, setCompetitorSearchError] = useState("");
  const [manualCompetitorName, setManualCompetitorName] = useState("");
  const [draft, setDraft] = useState<Draft>(() => createDefaultDraft(language));
  const languageRef = useRef(language);
  const currentAutomaticSearchKey = useRef("");
  const lastAutomaticSearchKey = useRef<string | null>(null);
  const searchRequestSequence = useRef(0);

  // Keep the latest locale available to a future account/key restoration without
  // making locale changes themselves trigger another restoration.
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    if (!userId || !draftStorageKey) return;

    const fallback = createDefaultDraft(languageRef.current);
    let result: OnboardingDraftRestorationResult = { status: "unavailable", draft: fallback };
    try {
      result = restoreOnboardingDraftFromStorageResult(
        window.localStorage,
        draftStorageKey,
        fallback,
      );
    } catch {
      // Access to localStorage itself can fail (for example, in restricted contexts).
      // Preserve the fallback draft but do not authorize autosave.
    }

    // The draft is restored only after mount and only for the exact user/storage key.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(result.draft);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRestoration({ userId, storageKey: draftStorageKey, status: result.status });
  }, [userId, draftStorageKey]);

  const restorationMatchesCurrentKey =
    Boolean(userId && draftStorageKey) &&
    restoration !== null &&
    restoration.userId === userId &&
    restoration.storageKey === draftStorageKey;
  const canAutosave =
    restorationMatchesCurrentKey && restoration?.status !== "unavailable";

  useEffect(() => {
    if (!userId || !draftStorageKey || !canAutosave) return;
    try {
      const envelope: StoredDraftEnvelope = {
        version: 2,
        expiresAt: Date.now() + DRAFT_TTL_MS,
        data: draft,
      };
      window.localStorage.setItem(draftStorageKey, JSON.stringify(envelope));
    } catch {
      // Browser storage is best-effort; server validation remains authoritative.
    }
  }, [draft, draftStorageKey, canAutosave, userId]);

  const suggestedName = useMemo(() => suggestedNameFromUrl(draft.websiteUrl), [draft.websiteUrl]);
  const title = isFa ? "راه‌اندازی برند شما" : "Set up your brand";
  const subtitle = isFa
    ? "چند مرحله کوتاه برای ثبت اطلاعات برند و تعیین بازار هدف شما."
    : "A few guided steps to register your brand details and define its target market.";

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const addAlias = () => {
    const value = draft.aliasInput.trim();
    if (!value) return;
    if (draft.aliases.some((alias) => alias.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      update("aliasInput", "");
      return;
    }
    if (draft.aliases.length >= 20) {
      setError(isFa ? "حداکثر ۲۰ نام جایگزین می‌توانید ثبت کنید." : "You can add up to 20 aliases.");
      return;
    }
    setDraft((current) => ({ ...current, aliases: [...current.aliases, value], aliasInput: "" }));
    setError("");
  };

  const onAliasKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === "Tab") {
      if (event.key === "Enter") event.preventDefault();
      if (draft.aliasInput.trim()) addAlias();
    }
  };

  const automaticSearchKey = useMemo(() => JSON.stringify([
    draft.brandName.trim(),
    draft.businessSector,
    draft.websiteUrl.trim(),
    draft.aliases,
    draft.country.trim(),
    draft.marketCity.trim(),
    draft.marketRegion.trim(),
    draft.primaryLanguage,
    draft.marketScope,
  ]), [
    draft.aliases,
    draft.brandName,
    draft.businessSector,
    draft.country,
    draft.marketCity,
    draft.marketRegion,
    draft.marketScope,
    draft.primaryLanguage,
    draft.websiteUrl,
  ]);

  const searchCompetitors = useCallback(async (searchKey: string) => {
    if (lastAutomaticSearchKey.current === searchKey) return;
    if (currentAutomaticSearchKey.current !== searchKey) return;
    lastAutomaticSearchKey.current = searchKey;
    const requestId = ++searchRequestSequence.current;
    setCompetitorSearchError("");
    setDraft((current) => ({
      ...current,
      competitors: current.competitors.filter((candidate) => candidate.manuallyAdded || candidate.selected),
      competitorSearchKey: null,
      competitorSearchOutcome: null,
    }));
    setCompetitorSearchBusy(true);

    try {
      const response = await discoverCompetitorsAction({
        brandName: draft.brandName.trim(),
        businessSector: draft.businessSector,
        aliases: draft.aliases,
        websiteUrl: draft.websiteUrl.trim(),
        country: draft.country.trim(),
        marketCity: draft.marketCity.trim(),
        marketRegion: draft.marketRegion.trim(),
        primaryLanguage: draft.primaryLanguage,
        marketScope: draft.marketScope,
      });

      if (
        searchRequestSequence.current !== requestId ||
        currentAutomaticSearchKey.current !== searchKey
      ) return;

      if (!response.success) {
        const messages = {
          UNAUTHENTICATED: isFa ? "نشست شما معتبر نیست؛ دوباره وارد حساب شوید." : "Your session is not valid. Sign in again.",
          INVALID_INPUT: isFa ? "اطلاعات جست‌وجو معتبر نیست." : "The competitor search details are invalid.",
          SEARCH_NOT_CONFIGURED: isFa ? "جست‌وجوی خودکار پیکربندی نشده است. لطفاً حداقل سه رقیب را دستی وارد کنید." : "Automatic competitor discovery is not configured. Add at least three competitors manually.",
          INVALID_WEBSITE: isFa ? "آدرس وب‌سایت معتبر نیست." : "The Website URL is invalid.",
          SEARCH_UNAVAILABLE: isFa ? "سرویس جست‌وجو موقتاً در دسترس نیست. این خطا به معنی نبود رقیب نیست؛ لطفاً حداقل سه رقیب را دستی وارد کنید." : "Competitor discovery is temporarily unavailable. This does not mean no competitors exist; add at least three manually.",
          RATE_LIMITED: isFa ? "سهمیهٔ جست‌وجو فعلاً به پایان رسیده است. این وضعیت به معنی نبود رقیب نیست؛ لطفاً حداقل سه رقیب را دستی وارد کنید." : "The search allowance is temporarily exhausted. This does not mean no competitors exist; add at least three manually.",
        };
        setCompetitorSearchError(messages[response.code]);
        return;
      }

      if (response.result.expansionMode === "failed") {
        setCompetitorSearchError(isFa
          ? "جست‌وجو در محدودهٔ گسترده‌تر به دلیل خطای سرویس کامل نشد؛ این وضعیت به معنی نبود رقیب نیست. لطفاً حداقل سه رقیب را دستی وارد کنید."
          : "The broader search could not be completed because the search service failed. This does not mean no competitors exist; add at least three manually.");
        return;
      }

      const candidates = response.result.candidates.slice(0, 6);
      setDraft((current) => {
        const retained = current.competitors.filter((candidate) => candidate.manuallyAdded || candidate.selected);
        const retainedSelected = retained.filter((candidate) => candidate.selected).slice(0, 6);
        const retainedNames = new Set(retainedSelected.map((candidate) => normalizeCompetitorName(candidate.name)));
        const retainedDomains = new Set(
          retainedSelected.map((candidate) => candidate.domain).filter((value): value is string => Boolean(value)),
        );
        const suggestions = candidates
          .filter((candidate) =>
            !retainedDomains.has(candidate.domain) &&
            !retainedNames.has(normalizeCompetitorName(candidate.name)),
          )
          .slice(0, 6)
          .map((candidate) => ({ ...candidate, selected: false }));
        return {
          ...current,
          competitors: [...retainedSelected, ...suggestions],
          competitorSearchKey: searchKey,
          competitorSearchOutcome: candidates.length > 0 ? "found" : "none",
        };
      });
      setCompetitorSearchError("");
    } catch {
      if (
        searchRequestSequence.current === requestId &&
        currentAutomaticSearchKey.current === searchKey
      ) {
        setCompetitorSearchError(isFa
          ? "اجرای جست‌وجو با خطای فنی روبه‌رو شد؛ این وضعیت به معنی نبود رقیب نیست. لطفاً حداقل سه رقیب را دستی وارد کنید."
          : "Competitor discovery failed technically. This does not mean no competitors exist; add at least three manually.");
      }
    } finally {
      if (searchRequestSequence.current === requestId) setCompetitorSearchBusy(false);
    }
  }, [
    draft.aliases,
    draft.brandName,
    draft.businessSector,
    draft.country,
    draft.marketCity,
    draft.marketRegion,
    draft.marketScope,
    draft.primaryLanguage,
    draft.websiteUrl,
    isFa,
  ]);

  useLayoutEffect(() => {
    currentAutomaticSearchKey.current = automaticSearchKey;
  }, [automaticSearchKey]);

  useEffect(() => {
    if (step !== 4 || !userId || !restorationMatchesCurrentKey) return;
    if (draft.competitorSearchKey === automaticSearchKey) return;
    if (lastAutomaticSearchKey.current === automaticSearchKey) return;
    void searchCompetitors(automaticSearchKey);
  }, [
    automaticSearchKey,
    draft.competitorSearchKey,
    restorationMatchesCurrentKey,
    searchCompetitors,
    step,
    userId,
  ]);

  const addManualCompetitor = () => {
    const name = manualCompetitorName.trim();
    const normalizedName = normalizeCompetitorName(name);
    if (name.length < 2 || name.length > 160) {
      setCompetitorSearchError(isFa ? "نام رقیب باید بین ۲ تا ۱۶۰ نویسه باشد." : "A competitor name must be between 2 and 160 characters.");
      return;
    }
    if (draft.competitors.some((candidate) => normalizeCompetitorName(candidate.name) === normalizedName)) {
      setCompetitorSearchError(isFa ? "این نام قبلاً در جدول ثبت شده است." : "This competitor is already in the table.");
      return;
    }
    if (draft.competitors.filter((candidate) => candidate.selected).length >= 6) {
      setCompetitorSearchError(isFa ? "حداکثر شش رقیب قابل ثبت است." : "You can select or manually add up to six competitors.");
      return;
    }
    const manualEntry: OnboardingCompetitor = {
      domain: null,
      name,
      url: null,
      title: name,
      description: "",
      provider: "manual",
      rank: 0,
      evidenceQuery: "Manually added by the user",
      manuallyAdded: true,
      selected: true,
    };
    setDraft((current) => ({ ...current, competitors: [...current.competitors, manualEntry] }));
    setManualCompetitorName("");
    setCompetitorSearchError("");
  };

  const next = () => {
    setError("");
    if (step === 0 && draft.organizationType === "agency") {
      setError(isFa
        ? "مسیر آژانس به مدل مستقل مدیریت چند مشتری نیاز دارد و هنوز برای اجرا فعال نشده است. فعلاً مسیر برند را انتخاب کنید."
        : "Agency onboarding requires a separate multi-client model and is not enabled yet. Please use the Brand path for now.");
      return;
    }
    if (step === 1 && !validWebsiteUrl(draft.websiteUrl)) {
      setError(isFa ? "یک دامنه عمومی معتبر با HTTP یا HTTPS وارد کنید." : "Enter a valid public Website domain using HTTP or HTTPS.");
      return;
    }
    if (step === 2 && !draft.brandName.trim()) {
      setError(isFa ? "نام برند را وارد کنید." : "Enter your brand name.");
      return;
    }
    if (step === 2 && !draft.businessSector) {
      setError(isFa ? "حوزه فعالیت برند را انتخاب کنید." : "Select your business sector.");
      return;
    }
    if (step === 3 && (!isValidCountryName(draft.country) || !draft.primaryLanguage || !hasValidMarketLocation(draft))) {
      setError(isFa
        ? "کشور، زبان اصلی و موقعیت متناسب با محدودهٔ بازار را مشخص کنید."
        : "Choose the country, primary language and the city/region required by the selected market scope.");
      return;
    }
    if (step < 4) setStep((current) => current + 1);
  };

  const back = () => {
    setError("");
    setStep((current) => Math.max(0, current - 1));
  };

  const finish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!draft.businessSector) {
      setStep(2);
      setError(isFa ? "حوزه فعالیت برند را انتخاب کنید." : "Select your business sector.");
      return;
    }
    if (!isValidCountryName(draft.country) || !draft.primaryLanguage || !hasValidMarketLocation(draft)) {
      setStep(3);
      setError(isFa ? "کشور، زبان اصلی و موقعیت متناسب با محدودهٔ بازار را مشخص کنید." : "Choose the country, primary language and the city/region required by the selected market scope.");
      return;
    }
    if (!validWebsiteUrl(draft.websiteUrl)) {
      setStep(1);
      setError(isFa ? "یک دامنه عمومی معتبر با HTTP یا HTTPS وارد کنید." : "Enter a valid public Website domain using HTTP or HTTPS.");
      return;
    }
    const selectedCount = draft.competitors.filter((candidate) => candidate.selected).length;
    if (selectedCount < 3 || selectedCount > 6) {
      setError(isFa ? "برای ادامه باید حداقل سه و حداکثر شش رقیب انتخاب یا دستی ثبت کنید." : "Add at least three and no more than six competitors before continuing.");
      return;
    }
    if (!draftStorageKey) {
      setError(isFa ? "نشست کاربری معتبر نیست؛ دوباره وارد حساب شوید." : "Your user session is unavailable. Sign in again.");
      return;
    }
    try {
      const envelope: StoredDraftEnvelope = {
        version: 2,
        expiresAt: Date.now() + DRAFT_TTL_MS,
        data: draft,
      };
      window.localStorage.setItem(draftStorageKey, JSON.stringify(envelope));
    } catch {
      setError(isFa ? "ذخیرهٔ اطلاعات فرم در مرورگر انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی و دوباره تلاش کنید." : "Your onboarding draft could not be saved in this browser. Check browser storage and try again.");
      return;
    }
    router.push("/" + routeLocale + "/pricing");
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (step < 4) {
      event.preventDefault();
      next();
      return;
    }
    void finish(event);
  };

  const cardClass = "rounded-2xl border p-4 text-start transition-colors";
  const inputClass = "w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--sky-blue-500)] focus:ring-2 focus:ring-[var(--sky-blue-500)]/15";
  const selectedCompetitors = draft.competitors.filter((candidate) => candidate.selected);
  const suggestedCompetitors = draft.competitors.filter((candidate) => !candidate.manuallyAdded).slice(0, 6);
  const competitorSearchSummary = draft.competitorSearchOutcome === "none"
    ? (isFa ? "در محدودهٔ بازار انتخاب‌شده پیشنهاد رقیبی پیدا نشد. لطفاً حداقل سه رقیب را دستی وارد کنید." : "No competitor suggestions were found for the selected market. Add at least three manually.")
    : "";

  if (!userId || !restorationMatchesCurrentKey) {
    return <div className="flex min-h-[50vh] items-center justify-center text-sm text-[var(--text-muted)]">{isFa ? "در حال بازیابی فرم..." : "Restoring your form..."}</div>;
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-7" dir={direction}>
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-[var(--sky-blue-500)]">
          <Globe2 size={22} />
          <span className="text-xs font-black uppercase tracking-[0.18em]"><span className="normal-case">{isFa ? "اوژن" : "oxenn"}</span> · {isFa ? "راه‌اندازی اولیه" : "FIRST-RUN SETUP"}</span>
          </div>
          <a href={`/${routeLocale}/dashboard/profile`} className="text-xs font-semibold text-[var(--text-secondary)] underline-offset-4 hover:underline">
            {isFa ? "تنظیمات حساب" : "Account settings"}
          </a>
        </div>
        <h1 className="text-2xl font-black text-[var(--text-primary)] md:text-3xl">{title}</h1>
        <p className="text-sm leading-7 text-[var(--text-muted)]">{subtitle}</p>
      </header>

      <section className="space-y-3" aria-label={isFa ? "پیشرفت راه‌اندازی" : "Onboarding progress"}>
        <div className="flex items-center justify-between text-xs font-bold text-[var(--text-muted)]">
          <span>{isFa ? `مرحله ${step + 1} از ۵` : `Step ${step + 1} of 5`}</span>
          <span>{Math.round(((step + 1) / 5) * 100)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--muted-surface)]">
          <div className="h-full rounded-full bg-[var(--sky-blue-500)] transition-all" style={{ width: `${((step + 1) / 5) * 100}%` }} />
        </div>
      </section>

      <form onSubmit={handleFormSubmit} className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm md:p-8">
        {step === 0 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-[var(--text-primary)]">{isFa ? "نوع سازمان خود را مشخص کنید" : "What type of organization are you setting up?"}</h2>
              <p className="text-sm text-[var(--text-muted)]">{isFa ? "این انتخاب، زمینه تحلیل و پیشنهادهای اوژن را مشخص می‌کند." : "This determines the context for oxenn's analysis and recommendations."}</p>
            </div>
            <button type="button" onClick={() => update("organizationType", "brand")} className={cardClass + (draft.organizationType === "brand" ? " border-[var(--sky-blue-500)] bg-[var(--sky-blue-500)]/5" : " border-[var(--border)]")}>
              <span className="block font-extrabold text-[var(--text-primary)]">{isFa ? "برند" : "Brand"}</span>
              <span className="mt-1 block text-sm leading-6 text-[var(--text-muted)]">{isFa ? "راه‌اندازی و مدیریت حضور دیجیتال برند خودتان." : "Set up and manage your own brand's digital presence."}</span>
            </button>
            <button type="button" onClick={() => update("organizationType", "agency")} className={cardClass + (draft.organizationType === "agency" ? " border-amber-500 bg-amber-500/5" : " border-[var(--border)]")}>
              <span className="block font-extrabold text-[var(--text-primary)]">{isFa ? "آژانس" : "Agency"}</span>
              <span className="mt-1 block text-sm leading-6 text-[var(--text-muted)]">{isFa ? "مدیریت چند برند و مشتری؛ مسیر مستقل آژانس هنوز در حال طراحی است." : "Manage multiple brands and clients; the dedicated Agency flow is still being designed."}</span>
            </button>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-[var(--text-primary)]">{isFa ? "آدرس وب‌سایت شما چیست؟" : "What is your Website URL?"}</h2>
              <p className="text-sm text-[var(--text-muted)]">{isFa ? "وب‌سایت اصلی را وارد کنید. ایجاد فضای کاری تنها پس از تکمیل سفارش و تأیید پرداخت از سمت سرور مجاز خواهد بود." : "Enter your primary Website. A Workspace can be created only after an order is completed and payment is confirmed by the server."}</p>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--background)] p-2">
              <Globe2 className="ms-2 shrink-0 text-[var(--text-muted)]" size={20} />
              <input className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-[var(--text-primary)] outline-none" type="text" inputMode="url" autoComplete="url" placeholder="https://example.com" value={draft.websiteUrl} onChange={(event) => update("websiteUrl", event.target.value)} />
              {validWebsiteUrl(draft.websiteUrl) && <CheckCircle2 className="me-2 shrink-0 text-emerald-500" size={19} />}
            </div>
            <p className="text-xs leading-6 text-[var(--text-muted)]">{isFa ? "در مرحله بعد نام برند و نام‌های جایگزین آن را مشخص می‌کنید." : "You will confirm the Brand name and its aliases in the next step."}</p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-[var(--text-primary)]">{isFa ? "نام برند شما چیست؟" : "What is your Brand name?"}</h2>
              <p className="text-sm text-[var(--text-muted)]">{isFa ? "نام اصلی و نام‌های جایگزین را ثبت کنید؛ نام‌های جایگزین برند مستقل ایجاد نمی‌کنند." : "Add the canonical name and any aliases. Aliases do not create separate Brands."}</p>
            </div>
            <label htmlFor="brand-name" className="block space-y-2">
              <span className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "نام اصلی برند" : "Canonical Brand name"}</span>
              <div className="flex gap-2">
                <input id="brand-name" className={inputClass} value={draft.brandName} onChange={(event) => update("brandName", event.target.value)} maxLength={160} required />
                <button type="button" onClick={() => update("brandName", suggestedName)} disabled={!suggestedName} className="shrink-0 rounded-xl border border-[var(--border)] px-3 text-xs font-bold text-[var(--text-secondary)] disabled:opacity-40" title={isFa ? "استفاده از نام پیشنهادی وب‌سایت" : "Use Website name suggestion"}>↵</button>
              </div>
              {suggestedName && <p className="text-xs text-[var(--text-muted)]">{isFa ? "پیشنهاد بر اساس دامنه:" : "Suggested from domain:"} {suggestedName}</p>}
            </label>
            <div className="space-y-2">
              <label className="text-xs font-bold text-[var(--text-secondary)]" htmlFor="brand-alias">{isFa ? "نام‌های دیگر برند (اختیاری)" : "Other Brand names (optional)"}</label>
              <div className="flex gap-2">
                <input id="brand-alias" maxLength={120} className={inputClass} value={draft.aliasInput} onChange={(event) => update("aliasInput", event.target.value)} onKeyDown={onAliasKeyDown} placeholder={isFa ? "نام جایگزین را وارد کنید" : "Enter an alias"} />
                <button type="button" onClick={addAlias} className="flex shrink-0 items-center gap-1 rounded-xl border border-[var(--border)] px-3 text-xs font-bold text-[var(--text-secondary)]"><Plus size={15} />{isFa ? "افزودن" : "Add"}</button>
              </div>
              {draft.aliases.length > 0 && <ul className="flex flex-wrap gap-2">{draft.aliases.map((alias) => <li key={alias} className="flex items-center gap-2 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-primary)]">{alias}<button type="button" onClick={() => update("aliases", draft.aliases.filter((value) => value !== alias))} aria-label={isFa ? `حذف ${alias}` : `Remove ${alias}`}><X size={13} /></button></li>)}</ul>}
            </div>
            <label htmlFor="business-sector" className="block space-y-2">
              <span className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "حوزه فعالیت برند" : "Business sector"}</span>
              <select id="business-sector" className={inputClass} value={draft.businessSector} onChange={(event) => update("businessSector", event.target.value as Draft["businessSector"])} required>
                <option value="">{isFa ? "حوزه فعالیت را انتخاب کنید" : "Select your business sector"}</option>
                {BUSINESS_SECTORS.map((sector) => (
                  <option key={sector.value} value={sector.value}>{isFa ? `${sector.fa} / ${sector.en}` : `${sector.en} / ${sector.fa}`}</option>
                ))}
              </select>
              <span className="block text-xs leading-5 text-[var(--text-muted)]">{isFa ? "این انتخاب مبنای جست‌وجوی رقبا و دسته‌بندی بازار شما خواهد بود." : "This selection is used to focus competitor discovery and market categorization."}</span>
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-[var(--text-primary)]">{isFa ? "جزئیات بیشتری درباره برند شما" : "A little more about your Brand"}</h2>
              <p className="text-sm text-[var(--text-muted)]">{isFa ? "ما از این اطلاعات برای شناخت بازار، یافتن رقبا و پیشنهادهای مرتبط استفاده می‌کنیم." : "We use this information to understand your market, discover competitors and make relevant recommendations."}</p>
            </div>
            <fieldset className="space-y-3">
              <legend className="text-xs font-extrabold text-[var(--text-secondary)]">{isFa ? "بازار هدف" : "Target market"}</legend>
              <div className="grid gap-2">
                {marketOptions.map((option) => (
                  <button key={option.value} type="button" onClick={() => update("marketScope", option.value)} className={cardClass + (draft.marketScope === option.value ? " border-[var(--sky-blue-500)] bg-[var(--sky-blue-500)]/5" : " border-[var(--border)]")}>
                    <span className="block text-sm font-bold text-[var(--text-primary)]">{isFa ? option.fa : option.en}</span>
                    <span className="mt-1 block text-xs leading-5 text-[var(--text-muted)]">{isFa ? option.detailFa : option.detailEn}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-4 md:grid-cols-2">
              <label htmlFor="brand-country" className="space-y-2">
                <span className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "کشور محل تأسیس" : "Country of establishment"}</span>
                <input id="brand-country" className={inputClass} value={draft.country} onChange={(event) => update("country", event.target.value)} maxLength={120} required />
              </label>
              <label htmlFor="brand-primary-language" className="space-y-2">
                <span className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "زبان اصلی" : "Primary language"}</span>
                <select id="brand-primary-language" className={inputClass} value={draft.primaryLanguage} onChange={(event) => update("primaryLanguage", event.target.value as Draft["primaryLanguage"])}>
                  {languages.map((item) => <option key={item.value} value={item.value}>{isFa ? item.fa : item.en}</option>)}
                </select>
              </label>
            </div>
            {(draft.marketScope === "local" || draft.marketScope === "regional") && (
              <div className="grid gap-4 md:grid-cols-2">
                {draft.marketScope === "local" && (
                  <label htmlFor="brand-market-city" className="space-y-2">
                    <span className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "شهر یا محدودهٔ محلی" : "City or local area"}</span>
                    <input id="brand-market-city" className={inputClass} value={draft.marketCity} onChange={(event) => update("marketCity", event.target.value)} maxLength={120} required />
                  </label>
                )}
                <label htmlFor="brand-market-region" className="space-y-2">
                  <span className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "استان یا منطقه" : "Province or region"}</span>
                  <input id="brand-market-region" className={inputClass} value={draft.marketRegion} onChange={(event) => update("marketRegion", event.target.value)} maxLength={120} required />
                </label>
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-[var(--text-primary)]">{isFa ? "رقبای برند شما" : "Your brand's competitors"}</h2>
              <p className="text-sm leading-6 text-[var(--text-muted)]">{isFa
                ? "برندهای مرتبط با حوزهٔ فعالیت و بازار هدف شما در این بخش نمایش داده می‌شوند. می‌توانید آن‌ها را با نام‌های واردشدهٔ دستی ترکیب کنید."
                : "Relevant brands for your business sector and target market appear here. You can combine them with names entered manually."}</p>
            </div>

            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-bold text-[var(--text-secondary)]">
                {isFa ? "رقبای انتخاب‌شده: " + selectedCompetitors.length + " از ۶" : "Selected competitors: " + selectedCompetitors.length + " / 6"}
              </p>
              <span className="text-xs text-[var(--text-muted)]">{isFa ? "حداقل ۳ رقیب لازم است" : "At least 3 are required"}</span>
            </div>

            {competitorSearchSummary && <p role="status" className="text-xs leading-6 text-[var(--text-muted)]">{competitorSearchSummary}</p>}
            {competitorSearchError && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-500">{competitorSearchError}</p>}

            {suggestedCompetitors.length > 0 ? (
              <section className="space-y-2" aria-label={isFa ? "پیشنهادهای اوژن" : "Oxenn suggestions"}>
                <p className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "برای افزودن پیشنهادها کلیک کنید" : "Select a suggested competitor"}</p>
                <div className="flex flex-wrap gap-2">
                  {suggestedCompetitors.map((candidate) => {
                    const key = competitorKey(candidate);
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={candidate.selected || selectedCompetitors.length >= 6}
                        onClick={() => {
                          if (selectedCompetitors.length >= 6) {
                            setCompetitorSearchError(isFa ? "حداکثر شش رقیب قابل انتخاب است." : "You can select up to six competitors.");
                            return;
                          }
                          setDraft((current) => ({
                            ...current,
                            competitors: current.competitors.map((item) =>
                              competitorKey(item) === key ? { ...item, selected: true } : item,
                            ),
                          }));
                        }}
                        className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--background)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--sky-blue-500)] hover:bg-[var(--sky-blue-500)]/10 disabled:cursor-default disabled:border-emerald-500/40 disabled:text-emerald-600"
                        dir="auto"
                      >
                        {candidate.selected ? "✓ " : ""}{candidate.name}
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : (
              !competitorSearchBusy && !competitorSearchError && draft.competitorSearchOutcome !== "none" && (
                <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-sm leading-6 text-[var(--text-muted)]">
                  {isFa
                    ? "در حال حاضر پیشنهادی برای نمایش وجود ندارد؛ می‌توانید نام رقبا را در بخش زیر دستی وارد کنید."
                    : "There are no suggestions to display. You can enter competitor names manually below."}
                </p>
              )
            )}

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)]">{isFa ? "جدول رقبای انتخاب‌شده" : "Selected competitors"}</h3>
                <span className="text-xs text-[var(--text-muted)]">{selectedCompetitors.length} / 6</span>
              </div>
              <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                <table className="w-full min-w-[560px] text-start text-sm">
                  <thead className="bg-[var(--muted-surface)] text-xs text-[var(--text-secondary)]">
                    <tr>
                      <th scope="col" className="px-3 py-3 font-bold">{isFa ? "نام رقیب" : "Competitor name"}</th>
                      <th scope="col" className="px-3 py-3 font-bold">{isFa ? "وب‌سایت" : "Website"}</th>
                      <th scope="col" className="px-3 py-3 font-bold">{isFa ? "نحوه افزودن" : "Added by"}</th>
                      <th scope="col" className="px-3 py-3 font-bold">{isFa ? "حذف" : "Remove"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {selectedCompetitors.length === 0 ? (
                      <tr><td colSpan={4} className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">{isFa ? "هنوز رقیبی به جدول اضافه نشده است." : "No competitors have been added to the table yet."}</td></tr>
                    ) : selectedCompetitors.map((candidate) => {
                      const key = competitorKey(candidate);
                      return (
                        <tr key={key}>
                          <td className="px-3 py-3 font-semibold text-[var(--text-primary)]" dir="auto">{candidate.name}</td>
                          <td className="px-3 py-3 text-xs text-[var(--text-secondary)]">
                            {candidate.url
                              ? <a href={candidate.url} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">{candidate.domain ?? candidate.url}</a>
                              : <span className="text-[var(--text-muted)]">—</span>}
                          </td>
                          <td className="px-3 py-3 text-xs text-[var(--text-muted)]">{candidate.manuallyAdded ? (isFa ? "ورود دستی" : "Manual") : (isFa ? "پیشنهاد اوژن" : "Oxenn suggestion")}</td>
                          <td className="px-3 py-3">
                            <button type="button" onClick={() => setDraft((current) => ({
                              ...current,
                              competitors: current.competitors.flatMap((item) => {
                                if (competitorKey(item) !== key) return [item];
                                return item.manuallyAdded ? [] : [{ ...item, selected: false }];
                              }),
                            }))} aria-label={isFa ? `حذف ${candidate.name}` : `Remove ${candidate.name}`} className="rounded-lg p-1 text-[var(--text-muted)] hover:text-rose-500">
                              <X size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="space-y-2 border-t border-[var(--border)] pt-4">
              <label htmlFor="manual-competitor-name" className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "افزودن نام رقیب به‌صورت دستی" : "Add a competitor name manually"}</label>
              <div className="flex gap-2">
                <input id="manual-competitor-name" value={manualCompetitorName} onChange={(event) => setManualCompetitorName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addManualCompetitor(); } }} placeholder={isFa ? "نام برند رقیب" : "Competitor brand name"} maxLength={160} className={inputClass} />
                <button type="button" onClick={addManualCompetitor} className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--border)] px-3 text-xs font-bold text-[var(--text-secondary)]"><Plus size={15} />{isFa ? "افزودن" : "Add"}</button>
              </div>
            </div>
            <p className="text-xs leading-6 text-[var(--text-muted)]">{isFa
              ? "ترکیب پیشنهادهای اوژن و نام‌های واردشدهٔ دستی مجاز است؛ برای ادامه باید دست‌کم سه و حداکثر شش رقیب در جدول داشته باشید."
              : "You may combine Oxenn suggestions with manually added names. Continue only when the table contains three to six competitors."}</p>
          </div>
        )}

        {error && <p role="alert" aria-live="assertive" className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm leading-6 text-rose-500">{error}</p>}

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
          <button type="button" onClick={back} disabled={step === 0} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-bold text-[var(--text-secondary)] disabled:invisible">
            {isFa ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}{isFa ? "قبلی" : "Back"}
          </button>
          {step < 4 ? (
            <button type="button" onClick={next} className="inline-flex items-center gap-2 rounded-xl bg-[var(--sky-blue-500)] px-5 py-3 text-sm font-extrabold text-white">
              {isFa ? "بعدی" : "Continue"}{isFa ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
            </button>
          ) : (
            <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[var(--sky-blue-500)] px-5 py-3 text-sm font-extrabold text-white">
              <CheckCircle2 size={16} />
              {isFa ? "ادامه به صفحه تعرفه‌ها" : "Continue to pricing"}
            </button>
          )}
        </div>
      </form>
      <p className="text-center text-xs leading-6 text-[var(--text-muted)]">{isFa ? "پیش‌نویس فرم تا زمان انقضا در همین مرورگر نگهداری می‌شود. ایجاد فضای کاری منوط به سفارش و تأیید پرداخت از سمت سرور است." : "The onboarding draft is retained in this browser until expiry. Workspace creation requires a server-confirmed paid order."}</p>
    </div>
  );
}
