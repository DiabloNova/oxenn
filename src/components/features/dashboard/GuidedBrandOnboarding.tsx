"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Globe2, LoaderCircle, Plus, Search, X } from "lucide-react";
import { getDomain } from "tldts";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";
import { completeBrandOnboardingAction, type BrandOnboardingInput } from "@/app/actions/brand-onboarding";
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
  primaryLanguage: BrandOnboardingInput["primaryLanguage"];
  competitors: OnboardingCompetitor[];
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
  domainVerification?: unknown;
};

type DomainVerificationState = {
  domain: string;
  token: string;
  recordName: string;
  recordType: "TXT";
  recordValue: string;
  expiresAt: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function restoreDomainVerificationState(
  value: unknown,
  websiteUrl: string,
  now = Date.now(),
): DomainVerificationState | null {
  if (!isRecord(value)) return null;
  const normalized = normalizeWebsiteUrl(websiteUrl);
  const expiresAt = typeof value.expiresAt === "string" ? Date.parse(value.expiresAt) : Number.NaN;
  if (
    !normalized ||
    typeof value.domain !== "string" ||
    value.domain !== normalized.domain ||
    typeof value.token !== "string" ||
    value.token.length === 0 ||
    value.token.length > 2048 ||
    typeof value.recordName !== "string" ||
    value.recordName !== `_oxenn-verification.${normalized.domain}` ||
    value.recordType !== "TXT" ||
    typeof value.recordValue !== "string" ||
    typeof value.expiresAt !== "string" ||
    value.recordValue.length === 0 ||
    new TextEncoder().encode(value.recordValue).length > 255 ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= now
  ) return null;

  return {
    domain: value.domain,
    token: value.token,
    recordName: value.recordName,
    recordType: "TXT",
    recordValue: value.recordValue,
    expiresAt: value.expiresAt,
  };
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
    primaryLanguage: language === "fa" ? "fa" : "en",
    competitors: [],
  };
}

/** Match the server-side country constraints before submitting the form. */
export function isValidCountryName(value: string): boolean {
  const country = value.trim();
  return country.length >= 2 && country.length <= 120;
}

/** Export the complete local draft so users can retain it when an existing Workspace wins onboarding. */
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
  return value.flatMap((entry): OnboardingCompetitor[] => {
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
    const safeSourceUrl = hasValidWebsite && typeof entry.url === "string" ? new URL(entry.url) : null;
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
  }).slice(0, 20);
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
      primaryLanguage:
        typeof saved.primaryLanguage === "string" &&
        SUPPORTED_LANGUAGES.includes(saved.primaryLanguage as BrandOnboardingInput["primaryLanguage"])
          ? (saved.primaryLanguage as BrandOnboardingInput["primaryLanguage"])
          : fallback.primaryLanguage,
      competitors,
    };
  } catch {
    return null;
  }
}

const marketOptions: Array<{ value: MarketScope; fa: string; en: string; detailFa: string; detailEn: string }> = [
  { value: "global", fa: "جهانی", en: "Global", detailFa: "مشتریانی از سراسر دنیا، بدون یک بازار اصلی.", detailEn: "Customers worldwide, without one primary market." },
  { value: "primary_plus_international", fa: "بازار اصلی + مشتریان بین‌المللی", en: "Primary + international", detailFa: "بازار داخلی قوی در کنار مشتریان بین‌المللی.", detailEn: "A strong home market alongside international customers." },
  { value: "countrywide", fa: "کشوری", en: "Countrywide", detailFa: "فعالیت در تمام نقاط یک کشور.", detailEn: "Operating throughout one country." },
  { value: "regional", fa: "منطقه‌ای", en: "Regional", detailFa: "فعالیت در یک منطقه، استان یا بخش مشخص.", detailEn: "Operating in a defined region, province or area." },
  { value: "local", fa: "محلی", en: "Local", detailFa: "فعالیت در یک شهر یا محدوده محلی مشخص.", detailEn: "Operating in one city or a defined local area." },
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
  const { refreshSession, session } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const userId = session.user?.id ?? null;
  const draftStorageKey = userId ? getOnboardingDraftStorageKey(userId) : null;
  const routeLocale = pathname.split("/")[1] === "fa" ? "fa" : "en";
  const isFa = language === "fa";
  const [step, setStep] = useState(0);
  const [restoredForUser, setRestoredForUser] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [competitorSearchBusy, setCompetitorSearchBusy] = useState(false);
  const [competitorSearchError, setCompetitorSearchError] = useState("");
  const [competitorSearchSummary, setCompetitorSearchSummary] = useState("");
  const [manualCompetitorName, setManualCompetitorName] = useState("");
  const lastAutomaticSearchKey = useRef<string | null>(null);
  const [error, setError] = useState("");
  const [domainVerification, setDomainVerification] = useState<DomainVerificationState | null>(null);
  const [existingWorkspaceDetected, setExistingWorkspaceDetected] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => createDefaultDraft(language));
  const verificationStorageKey = draftStorageKey
    ? `${draftStorageKey}:domain-verification:${encodeURIComponent(normalizeWebsiteUrl(draft.websiteUrl)?.domain ?? "unresolved")}`
    : null;

  useEffect(() => {
    if (!userId || !draftStorageKey) return;

    let restoredDraft = createDefaultDraft(language);
    let restoredVerification: DomainVerificationState | null = null;
    try {
      // Never migrate/read the shared v1 key: its owner cannot be established safely.
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      const raw = window.localStorage.getItem(draftStorageKey);
      if (raw) {
        const stored: unknown = JSON.parse(raw);
        const savedDraft = restoreOnboardingDraft(raw, restoredDraft);
        if (savedDraft) {
          restoredDraft = savedDraft;
          const savedDomain = normalizeWebsiteUrl(savedDraft.websiteUrl)?.domain ?? "unresolved";
          const savedVerificationKey = draftStorageKey
            ? `${draftStorageKey}:domain-verification:${encodeURIComponent(savedDomain)}`
            : null;
          const separateVerification = savedVerificationKey
            ? window.localStorage.getItem(savedVerificationKey)
            : null;
          const savedVerification = separateVerification
            ? JSON.parse(separateVerification)
            : isRecord(stored) ? stored.domainVerification : null;
          restoredVerification = restoreDomainVerificationState(savedVerification, savedDraft.websiteUrl);
        } else {
          window.localStorage.removeItem(draftStorageKey);
        }
      }
    } catch {
      try {
        window.localStorage.removeItem(draftStorageKey);
      } catch {
        // Storage cleanup is best-effort.
      }
    }

    // The draft is restored only after mount and only for the current authenticated user.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(restoredDraft);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDomainVerification(restoredVerification);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRestoredForUser(userId);
  }, [userId, draftStorageKey, language]);

  useEffect(() => {
    if (!userId || !draftStorageKey || restoredForUser !== userId) return;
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
  }, [draft, draftStorageKey, restoredForUser, userId]);

  useEffect(() => {
    if (!userId || !verificationStorageKey || restoredForUser !== userId) return;
    try {
      const storedRaw = window.localStorage.getItem(verificationStorageKey);
      if (domainVerification) {
        const validVerification = restoreDomainVerificationState(domainVerification, draft.websiteUrl);
        if (validVerification) {
          window.localStorage.setItem(verificationStorageKey, JSON.stringify(validVerification));
          return;
        }
      }
      if (storedRaw) {
        const storedVerification = restoreDomainVerificationState(JSON.parse(storedRaw), draft.websiteUrl);
        if (!storedVerification) window.localStorage.removeItem(verificationStorageKey);
      }
    } catch {
      // A malformed or inaccessible browser cache never overrides server validation.
    }
  }, [domainVerification, draft.websiteUrl, verificationStorageKey, restoredForUser, userId]);

  useEffect(() => {
    if (!verificationStorageKey || !userId) return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== verificationStorageKey) return;
      try {
        setDomainVerification(event.newValue
          ? restoreDomainVerificationState(JSON.parse(event.newValue), draft.websiteUrl)
          : null);
      } catch {
        setDomainVerification(null);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [draft.websiteUrl, verificationStorageKey, userId]);

  const suggestedName = useMemo(() => suggestedNameFromUrl(draft.websiteUrl), [draft.websiteUrl]);
  const title = isFa ? "راه‌اندازی برند شما" : "Set up your brand";
  const subtitle = isFa
    ? "چند مرحله کوتاه برای ثبت اطلاعات برند و تعیین بازار هدف شما."
    : "A few guided steps to register your brand details and define its target market.";

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (key === "websiteUrl") setDomainVerification(null);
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

  const searchCompetitors = useCallback(async () => {
    setCompetitorSearchError("");
    setCompetitorSearchSummary("");
    if (
      !draft.brandName.trim() || !draft.businessSector ||
      !validWebsiteUrl(draft.websiteUrl) || !isValidCountryName(draft.country)
    ) {
      setCompetitorSearchError(isFa
        ? "ابتدا وب‌سایت، نام برند، حوزه فعالیت و کشور را کامل کنید."
        : "Complete the Website, Brand name, business sector and country first.");
      return;
    }

    const searchKey = JSON.stringify([
      draft.brandName.trim(),
      draft.businessSector,
      draft.websiteUrl.trim(),
      draft.aliases,
      draft.country.trim(),
      draft.primaryLanguage,
      draft.marketScope,
    ]);
    const isNewSearchContext = lastAutomaticSearchKey.current !== searchKey;
    lastAutomaticSearchKey.current = searchKey;
    if (isNewSearchContext) {
      setDraft((current) => ({
        ...current,
        competitors: current.competitors.filter((candidate) => candidate.manuallyAdded),
      }));
    }

    setCompetitorSearchBusy(true);
    try {
      const response = await discoverCompetitorsAction({
        brandName: draft.brandName.trim(),
        businessSector: draft.businessSector,
        aliases: draft.aliases,
        websiteUrl: draft.websiteUrl.trim(),
        country: draft.country.trim(),
        primaryLanguage: draft.primaryLanguage,
        marketScope: draft.marketScope,
      });
      if (!response.success) {
        if (response.code === "RATE_LIMITED") {
          const waitSeconds = response.retryAfterSeconds;
          setCompetitorSearchError(isFa
            ? `تعداد درخواست‌های جست‌وجو به سقف مجاز رسیده است. حدود ${waitSeconds} ثانیه دیگر دوباره تلاش کنید.`
            : `The search request limit has been reached. Try again in about ${waitSeconds} seconds.`);
          return;
        }
        const messages = {
          UNAUTHENTICATED: isFa ? "نشست شما معتبر نیست؛ دوباره وارد حساب شوید." : "Your session is not valid. Sign in again.",
          INVALID_INPUT: isFa ? "اطلاعات جست‌وجو معتبر نیست." : "The search details are invalid.",
          SEARCH_NOT_CONFIGURED: isFa ? "هیچ ارائه‌دهنده جست‌وجویی پیکربندی نشده است. می‌توانید رقبا را دستی اضافه کنید." : "No search provider is configured. You can add competitors manually.",
          INVALID_WEBSITE: isFa ? "آدرس وب‌سایت معتبر نیست." : "The Website URL is invalid.",
          SEARCH_UNAVAILABLE: isFa ? "جست‌وجو موقتاً در دسترس نیست؛ می‌توانید بعداً دوباره تلاش کنید یا رقبا را دستی اضافه کنید." : "Search is temporarily unavailable. Try again later or add competitors manually.",
        };
        setCompetitorSearchError(messages[response.code]);
        return;
      }

      setDraft((current) => {
        const manual = current.competitors.filter((candidate) => candidate.manuallyAdded);
        const manualNames = new Set(manual.map((candidate) => candidate.name.toLocaleLowerCase()));
        const manualDomains = new Set(manual.map((candidate) => candidate.domain).filter((value): value is string => Boolean(value)));
        const suggestions = response.result.candidates
          .filter((candidate) =>
            !manualDomains.has(candidate.domain) &&
            !manualNames.has(candidate.name.toLocaleLowerCase()),
          )
          .map((candidate) => ({ ...candidate, selected: false }));
        return { ...current, competitors: [...manual, ...suggestions].slice(0, 20) };
      });

      const count = response.result.candidates.length;
      const expansionText = response.result.expansionMode === "geographic"
        ? (isFa ? "محدوده جغرافیایی یک سطح گسترش یافت." : "The geographic scope was expanded by one level.")
        : response.result.expansionMode === "query"
          ? (isFa
            ? "چون بازار جهانی گسترده‌ترین محدوده است، عبارت‌های جست‌وجو گسترده‌تر شدند."
            : "Because the global market is already the widest scope, the search terms were broadened instead.")
          : response.result.expansionMode === "failed"
            ? ""
            : (isFa ? "گسترش جغرافیایی لازم نبود." : "No broader search was needed.");
      const noResultMessage = response.result.expansionMode === "failed"
        ? (isFa
          ? "جست‌وجوی اولیه رقیبی پیدا نکرد و جست‌وجوی گسترده‌تر کامل نشد."
          : "The initial search found no competitors, and the broader follow-up search did not complete.")
        : (isFa
          ? "پس از بررسی اولیه و مرحله بعدی جست‌وجو، رقیبی پیدا نشد."
          : "No competitors were found after the initial and follow-up search.");
      const manualEntryPrompt = isFa
        ? "می‌توانید نام رقبا را دستی وارد کنید."
        : "You can add competitor names manually.";
      setCompetitorSearchSummary(count === 0
        ? [noResultMessage, expansionText, manualEntryPrompt].filter(Boolean).join(" ")
        : (isFa
          ? `${count} پیشنهاد رقیب پیدا شد. ${expansionText}`
          : `${count} competitor suggestions found. ${expansionText}`));
    } catch {
      setCompetitorSearchError(isFa ? "در اجرای جست‌وجو خطایی رخ داد." : "Competitor search could not be completed.");
    } finally {
      setCompetitorSearchBusy(false);
    }
  }, [
    draft.aliases,
    draft.brandName,
    draft.businessSector,
    draft.country,
    draft.marketScope,
    draft.primaryLanguage,
    draft.websiteUrl,
    isFa,
  ]);

  const automaticSearchKey = useMemo(() => JSON.stringify([
    draft.brandName.trim(),
    draft.businessSector,
    draft.websiteUrl.trim(),
    draft.aliases,
    draft.country.trim(),
    draft.primaryLanguage,
    draft.marketScope,
  ]), [
    draft.aliases,
    draft.brandName,
    draft.businessSector,
    draft.country,
    draft.marketScope,
    draft.primaryLanguage,
    draft.websiteUrl,
  ]);

  useEffect(() => {
    if (step !== 4 || !userId || restoredForUser !== userId || !draft.businessSector) return;
    if (lastAutomaticSearchKey.current === automaticSearchKey) return;
    void searchCompetitors();
  }, [automaticSearchKey, draft.businessSector, restoredForUser, searchCompetitors, step, userId]);

  const addManualCompetitor = () => {
    const name = manualCompetitorName.trim();
    const normalizedName = name.toLocaleLowerCase().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 160) {
      setCompetitorSearchError(isFa ? "نام رقیب باید بین ۲ تا ۱۶۰ نویسه باشد." : "A competitor name must be between 2 and 160 characters.");
      return;
    }
    if (draft.competitors.some((candidate) =>
      candidate.name.toLocaleLowerCase().replace(/\s+/g, " ") === normalizedName,
    )) {
      setCompetitorSearchError(isFa ? "این نام قبلاً در جدول ثبت شده است." : "This competitor is already in the table.");
      return;
    }
    const removableSuggestion = draft.competitors.some((candidate) => !candidate.manuallyAdded && !candidate.selected);
    if (draft.competitors.length >= 20 && !removableSuggestion) {
      setCompetitorSearchError(isFa ? "حداکثر ۲۰ رقیب انتخاب‌شده یا دستی قابل ثبت است." : "You can keep up to 20 selected or manually entered competitors.");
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
    setDraft((current) => {
      let competitors = current.competitors;
      if (competitors.length >= 20) {
        const removableIndex = competitors.findIndex((candidate) => !candidate.manuallyAdded && !candidate.selected);
        if (removableIndex >= 0) competitors = competitors.filter((_, index) => index !== removableIndex);
      }
      return { ...current, competitors: [...competitors, manualEntry] };
    });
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
    if (step === 3 && (!isValidCountryName(draft.country) || !draft.primaryLanguage)) {
      setError(isFa ? "کشور و زبان اصلی را مشخص کنید." : "Choose your country and primary language.");
      return;
    }
    if (step < 4) setStep((current) => current + 1);
  };

  const back = () => {
    setError("");
    setStep((current) => Math.max(0, current - 1));
  };

  const finish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (competitorSearchBusy) return;
    setError("");
    if (!draft.businessSector) {
      setStep(2);
      setError(isFa ? "حوزه فعالیت برند را انتخاب کنید." : "Select your business sector.");
      return;
    }
    if (draft.competitors.filter((candidate) => candidate.selected).length < 3) {
      setError(isFa
        ? "برای ادامه باید دست‌کم سه رقیب را در جدول انتخاب یا به‌صورت دستی اضافه کنید."
        : "Add or select at least three competitors in the table before continuing.");
      return;
    }
    if (!isValidCountryName(draft.country) || !draft.primaryLanguage) {
      setError(isFa ? "کشور و زبان اصلی را مشخص کنید." : "Choose your country and primary language.");
      return;
    }
    if (!validWebsiteUrl(draft.websiteUrl)) {
      setStep(1);
      setError(isFa ? "یک دامنه عمومی معتبر با HTTP یا HTTPS وارد کنید." : "Enter a valid public Website domain using HTTP or HTTPS.");
      return;
    }
    setBusy(true);
    try {
      const input: BrandOnboardingInput = {
        organizationType: "brand",
        websiteUrl: draft.websiteUrl.trim(),
        ...(domainVerification ? { domainVerificationToken: domainVerification.token } : {}),
        brandName: draft.brandName.trim(),
        aliases: draft.aliases,
        marketScope: draft.marketScope,
        country: draft.country.trim(),
        primaryLanguage: draft.primaryLanguage,
      };
      const result = await completeBrandOnboardingAction(input);
      if (!result.success) {
        if (result.errorCode === "DOMAIN_VERIFICATION_REQUIRED" || result.errorCode === "DOMAIN_VERIFICATION_PENDING") {
          setDomainVerification(result.verification);
          setStep(1);
          setError(isFa
            ? result.errorCode === "DOMAIN_VERIFICATION_PENDING"
              ? "رکورد تأیید هنوز در سامانه نام دامنه قابل مشاهده نیست. پس از ثبت رکورد، چند دقیقه صبر کنید و دوباره تلاش کنید."
              : "برای جلوگیری از ثبت دامنه دیگران، ابتدا مالکیت دامنه را با رکورد زیر تأیید کنید."
            : result.errorCode === "DOMAIN_VERIFICATION_PENDING"
              ? "The verification record is not visible in DNS yet. After publishing it, wait a few minutes and try again."
              : "To prevent someone else’s domain from being claimed, verify domain control using the TXT record below.");
          return;
        }
        if (result.errorCode === "CHECKOUT_UNAVAILABLE") {
          const domainOwnershipVerified = result.domainOwnershipVerified === true;
          setError(isFa
            ? domainOwnershipVerified
              ? "مالکیت دامنه تأیید شد، اما فرایند سفارش و پرداخت هنوز فعال نشده است. پیش‌نویس شما حفظ شده و هیچ فضای کاری ایجاد نشده است."
              : "فرایند سفارش و پرداخت در حال حاضر فعال نیست و مالکیت دامنه هنوز تأیید نشده است. پیش‌نویس شما حفظ شده و هیچ فضای کاری ایجاد نشده است."
            : domainOwnershipVerified
              ? "Domain ownership is verified, but checkout is not available yet. Your draft is preserved and no Workspace has been created."
              : "Checkout is currently unavailable, and domain ownership has not been verified. Your draft is preserved and no Workspace has been created.");
          return;
        }
        if (result.errorCode === "DOMAIN_ALREADY_CLAIMED") {
          setError(isFa
            ? "این دامنه قبلاً در اوژن ثبت شده است. دامنه دیگری وارد کنید؛ اگر مالک این دامنه هستید، برای بررسی موضوع با پشتیبانی تماس بگیرید."
            : "This domain is already claimed. Try another domain, or contact support if you believe you own it.");
          return;
        }
        throw new Error("ONBOARDING_FAILED");
      }
      if (result.outcome === "existing_workspace") {
        // An existing membership won the race; the submitted details were not provisioned.
        // Keep the draft available here and offer an explicit export before it is discarded.
        setExistingWorkspaceDetected(true);
        // Keep the client session user-only until the user acknowledges the
        // existing Workspace; ProtectedRoute would otherwise redirect away
        // before this explanation is visible.
        return;
      }
      // A retry after a committed-but-lost response is successful completion,
      // not an existing-workspace skip. Continue through the normal success path.
      await refreshSession();
      if (draftStorageKey) {
        try { window.localStorage.removeItem(draftStorageKey); } catch { /* ignore storage cleanup errors */ }
      }
      router.replace(`/${routeLocale}/dashboard/brand`);
      router.refresh();
    } catch {
      setError(isFa
        ? "ثبت اطلاعات انجام نشد. اتصال را بررسی کنید و دوباره تلاش کنید."
        : "Your Brand setup could not be saved. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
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
  const suggestedCompetitors = draft.competitors.filter((candidate) => !candidate.manuallyAdded);

  if (!userId || restoredForUser !== userId) {
    return <div className="flex min-h-[50vh] items-center justify-center text-sm text-[var(--text-muted)]">{isFa ? "در حال بازیابی فرم..." : "Restoring your form..."}</div>;
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-7" dir={direction}>
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-[var(--sky-blue-500)]">
          <Globe2 size={22} />
          <span className="text-xs font-black uppercase tracking-[0.18em]">OXENN · {isFa ? "راه‌اندازی اولیه" : "FIRST-RUN SETUP"}</span>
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

      {existingWorkspaceDetected ? (
        <section role="status" className="space-y-4 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6">
          <p className="text-sm leading-7 text-[var(--text-primary)]">{isFa
            ? "یک فضای کاری موجود برای حساب شما پیدا شد. اطلاعات این فرم روی آن اعمال نشده است. پیش از خروج می‌توانید پیش‌نویس کامل را دریافت کنید؛ ادامه به فضای کاری موجود، پیش‌نویس محلی را حذف خواهد کرد."
            : "An existing Workspace was found for your account. The information in this form was not applied. You can export the complete draft before leaving; continuing to the existing Workspace will discard the local draft."}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => {
              const blob = new Blob([serializeOnboardingDraft(draft)], { type: "application/json;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = `oxenn-onboarding-draft-${new Date().toISOString().slice(0, 10)}.json`;
              document.body.appendChild(link);
              link.click();
              link.remove();
              URL.revokeObjectURL(url);
            }} className="rounded-xl border border-[var(--border)] px-5 py-3 text-sm font-bold text-[var(--text-primary)]">
              {isFa ? "دریافت فایل پیش‌نویس" : "Download draft"}
            </button>
            <button type="button" onClick={async () => {
              if (draftStorageKey) {
                try {
                  window.localStorage.removeItem(draftStorageKey);
                } catch {
                  setError(isFa
                    ? "حذف پیش‌نویس از مرورگر ممکن نشد. ابتدا فایل پیش‌نویس را دریافت کنید و دوباره تلاش کنید."
                    : "The local draft could not be removed. Download it first, then try again.");
                  return;
                }
              }
              await refreshSession();
              router.replace(`/${routeLocale}/dashboard/brand`);
              router.refresh();
            }} className="rounded-xl bg-[var(--sky-blue-500)] px-5 py-3 text-sm font-extrabold text-white">
              {isFa ? "حذف پیش‌نویس و رفتن به فضای کاری" : "Discard draft and continue"}
            </button>
          </div>
          {error && <p role="alert" aria-live="assertive" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm leading-6 text-rose-500">{error}</p>}
        </section>
      ) : (
      <form onSubmit={handleFormSubmit} className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm md:p-8">
        {step === 0 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-[var(--text-primary)]">{isFa ? "نوع سازمان خود را مشخص کنید" : "What type of organization are you setting up?"}</h2>
              <p className="text-sm text-[var(--text-muted)]">{isFa ? "این انتخاب، مسیر راه‌اندازی متناسب با نوع فعالیت شما را مشخص می‌کند." : "This determines the setup path for your organization type."}</p>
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
            {domainVerification && normalizeWebsiteUrl(draft.websiteUrl)?.domain === domainVerification.domain && (
              <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--background)] p-4" role="group" aria-label={isFa ? "تأیید مالکیت دامنه" : "Domain ownership verification"}>
                <p className="text-sm font-bold text-[var(--text-primary)]">{isFa ? "تأیید مالکیت دامنه" : "Verify domain ownership"}</p>
                <p className="text-xs leading-6 text-[var(--text-muted)]">
                  {isFa
                    ? "یک رکورد متنی با مشخصات زیر در تنظیمات DNS دامنه اضافه کنید. پس از انتشار رکورد، فرایند ثبت را دوباره ارسال کنید. این کد فقط برای همین حساب و دامنه معتبر است."
                    : "Add the following TXT record in your domain’s DNS settings. After it propagates, submit the onboarding form again. This proof is bound to this account and domain."}
                </p>
                <div className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--text-secondary)]">{isFa ? "نام رکورد" : "Record name"}</span>
                  <code dir="ltr" className="block break-all rounded-lg border border-[var(--border)] p-2 text-[var(--text-primary)]">{domainVerification.recordName}</code>
                </div>
                <div className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--text-secondary)]">{isFa ? "نوع" : "Type"}</span>
                  <code dir="ltr" className="block rounded-lg border border-[var(--border)] p-2 text-[var(--text-primary)]">{domainVerification.recordType}</code>
                </div>
                <div className="space-y-1 text-xs">
                  <span className="font-bold text-[var(--text-secondary)]">{isFa ? "مقدار رکورد" : "Record value"}</span>
                  <code dir="ltr" className="block break-all rounded-lg border border-[var(--border)] p-2 text-[var(--text-primary)]">{domainVerification.recordValue}</code>
                </div>
                <p className="text-xs text-[var(--text-muted)]">{isFa ? "اعتبار کد تا " : "Challenge expires at "}{new Date(domainVerification.expiresAt).toLocaleString(isFa ? "fa-IR" : "en-US")}</p>
              </div>
            )}
            <p className="text-xs leading-6 text-[var(--text-muted)]">{isFa ? "در مرحله بعد نام برند را تأیید می‌کنید. محتوای وب‌سایت خزش یا جمع‌آوری نمی‌شود؛ فقط رکورد متنی دامنه برای احراز مالکیت بررسی خواهد شد." : "You will confirm the Brand name next. Website content is not crawled or collected; only the domain TXT record is checked to verify control."}</p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-[var(--text-primary)]">{isFa ? "نام برند شما چیست؟" : "What is your Brand name?"}</h2>
              <p className="text-sm text-[var(--text-muted)]">{isFa ? "نام اصلی و نام‌های جایگزین را ثبت کنید؛ نام‌های جایگزین برند مستقل ایجاد نمی‌کنند." : "Add the canonical name and any aliases. Aliases do not create separate Brands."}</p>
            </div>
            <label className="block space-y-2">
              <span className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "نام اصلی برند" : "Canonical Brand name"}</span>
              <div className="flex gap-2">
                <input className={inputClass} value={draft.brandName} onChange={(event) => update("brandName", event.target.value)} maxLength={160} required />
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
              <label className="space-y-2">
                <span className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "کشور محل تأسیس" : "Country of establishment"}</span>
                <input className={inputClass} value={draft.country} onChange={(event) => update("country", event.target.value)} maxLength={120} required />
              </label>
              <label className="space-y-2">
                <span className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "زبان اصلی" : "Primary language"}</span>
                <select className={inputClass} value={draft.primaryLanguage} onChange={(event) => update("primaryLanguage", event.target.value as Draft["primaryLanguage"])}>
                  {languages.map((item) => <option key={item.value} value={item.value}>{isFa ? item.fa : item.en}</option>)}
                </select>
              </label>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-black text-[var(--text-primary)]">{isFa ? "رقبای برند شما" : "Your brand's competitors"}</h2>
              <p className="text-sm leading-6 text-[var(--text-muted)]">{isFa
                ? "پس از ورود به این مرحله، اوژن بر اساس وب‌سایت، نام برند، حوزه فعالیت و موقعیت جغرافیایی شما به‌صورت خودکار جست‌وجو می‌کند. پیشنهادها را با کلیک انتخاب کنید یا نام رقبای دیگر را دستی اضافه کنید."
                : "Oxenn automatically searches using your Website, Brand name, selected business sector and geographic scope. Click a suggestion to add it to the table, or enter another competitor manually."}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-bold text-[var(--text-secondary)]">
                {isFa ? `رقبای ثبت‌شده در جدول: ${selectedCompetitors.length} از حداقل ۳` : `Competitors in the table: ${selectedCompetitors.length} / minimum 3`}
              </p>
              <button type="button" onClick={searchCompetitors} disabled={busy || competitorSearchBusy || !draft.businessSector} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-2.5 text-xs font-bold text-[var(--text-secondary)] disabled:opacity-50">
                {competitorSearchBusy ? <LoaderCircle size={15} className="animate-spin" /> : <Search size={15} />}
                {competitorSearchBusy ? (isFa ? "در حال جست‌وجو..." : "Searching...") : (isFa ? "جست‌وجوی مجدد" : "Search again")}
              </button>
            </div>

            {competitorSearchSummary && <p role="status" className="text-xs leading-6 text-[var(--text-muted)]">{competitorSearchSummary}</p>}
            {competitorSearchError && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-500">{competitorSearchError}</p>}

            {suggestedCompetitors.length > 0 ? (
              <section className="space-y-2" aria-label={isFa ? "پیشنهادهای اوژن" : "Oxenn suggestions"}>
                <p className="text-xs font-bold text-[var(--text-secondary)]">{isFa ? "پیشنهادهای اوژن؛ برای افزودن کلیک کنید" : "Oxenn suggestions — click a name to add it"}</p>
                <div className="competitor-suggestion-marquee" dir="ltr">
                  <div className="competitor-suggestion-track">
                    {[...suggestedCompetitors, ...suggestedCompetitors].map((candidate, index) => {
                      const key = competitorKey(candidate);
                      const duplicate = index >= suggestedCompetitors.length;
                      return (
                        <button
                          key={`${key}-${index}`}
                          type="button"
                          disabled={candidate.selected || duplicate}
                          aria-hidden={duplicate}
                          tabIndex={duplicate ? -1 : undefined}
                          onClick={() => setDraft((current) => ({
                            ...current,
                            competitors: current.competitors.map((item) =>
                              competitorKey(item) === key ? { ...item, selected: true } : item,
                            ),
                          }))}
                          className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--background)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--sky-blue-500)] hover:bg-[var(--sky-blue-500)]/10 disabled:cursor-default disabled:border-emerald-500/40 disabled:text-emerald-600"
                          dir="auto"
                        >
                          {candidate.selected ? "✓ " : ""}{candidate.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            ) : (
              !competitorSearchBusy && (
                <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-sm leading-6 text-[var(--text-muted)]">
                  {isFa
                    ? "هنوز پیشنهاد رقیبی در دسترس نیست. اگر جست‌وجوی خودکار نتیجه‌ای پیدا نکرد، می‌توانید نام برندهای رقیب را در بخش زیر وارد کنید."
                    : "No competitor suggestions are available yet. If automatic discovery found no results, enter competitor brand names below."}
                </p>
              )
            )}

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)]">{isFa ? "جدول رقبای انتخاب‌شده" : "Selected competitors"}</h3>
                <span className="text-xs text-[var(--text-muted)]">{selectedCompetitors.length} / 20</span>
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
              ? "برای رفتن به مرحله بعد باید حداقل سه نام رقیب در جدول ثبت شده باشد. پیشنهادهای اوژن فقط با کلیک وارد جدول می‌شوند و می‌توانید نام‌های دیگری را نیز دستی اضافه کنید."
              : "At least three competitor names must be in the table before continuing. Oxenn suggestions are added only when clicked; you can also enter other names manually."}</p>
          </div>
        )}

        {error && <p role="alert" aria-live="assertive" className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm leading-6 text-rose-500">{error}</p>}

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
          <button type="button" onClick={back} disabled={step === 0 || busy || competitorSearchBusy} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-bold text-[var(--text-secondary)] disabled:invisible">
            {isFa ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}{isFa ? "قبلی" : "Back"}
          </button>
          {step < 4 ? (
            <button type="button" onClick={next} className="inline-flex items-center gap-2 rounded-xl bg-[var(--sky-blue-500)] px-5 py-3 text-sm font-extrabold text-white">
              {isFa ? "بعدی" : "Continue"}{isFa ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
            </button>
          ) : (
            <button type="submit" disabled={busy || competitorSearchBusy || selectedCompetitors.length < 3} className="inline-flex items-center gap-2 rounded-xl bg-[var(--sky-blue-500)] px-5 py-3 text-sm font-extrabold text-white disabled:opacity-60">
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              {busy ? (isFa ? "در حال بررسی..." : "Checking...") : (isFa ? "بررسی و ادامه" : "Review and continue")}
            </button>
          )}
        </div>
      </form>
      )}
      <p className="text-center text-xs leading-6 text-[var(--text-muted)]">{isFa ? "پیش‌نویس فرم و درخواست تأیید دامنه تا زمان انقضا در همین مرورگر نگهداری می‌شوند. ایجاد فضای کاری منوط به سفارش و تأیید پرداخت از سمت سرور است." : "The form draft and domain-verification challenge are retained in this browser until expiry. Workspace creation requires a server-confirmed paid order."}</p>
    </div>
  );
}
