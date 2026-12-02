"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode, type ComponentType } from "react";
import { useTheme } from "@/components/ThemeProvider";
import { getBrandProfileAction, saveBrandProfileAction } from "@/app/actions/brand-profile";
import {
  EMPTY_BRAND_PROFILE_FIELDS,
  type BrandProfileLoadResult,
  type BrandProfileSectionId,
  type BrandProfileValues,
} from "@/features/brand-profile/contracts";
import {
  Building2,
  Globe2,
  Package,
  Users,
  Target,
  MessageCircle,
  FileText,
  UploadCloud,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Check,
  Info,
  ShieldCheck,
  Sparkles,
  Clock3,
  Link2,
} from "lucide-react";

type StringFieldKey = Exclude<keyof BrandProfileValues, "aliases">;

type SectionDefinition = {
  id: string;
  labelFa: string;
  labelEn: string;
  hintFa: string;
  hintEn: string;
  icon: ComponentType<{ size?: number; className?: string }>;
};

const sections: SectionDefinition[] = [
  {
    id: "identity",
    labelFa: "هویت برند",
    labelEn: "Brand identity",
    hintFa: "نام، وب‌سایت و مشخصات اصلی برند",
    hintEn: "Name, website and essential identity",
    icon: Building2,
  },
  {
    id: "market",
    labelFa: "بازار و زبان",
    labelEn: "Market & language",
    hintFa: "محدوده فعالیت و بازارهای هدف",
    hintEn: "Operating scope and target markets",
    icon: Globe2,
  },
  {
    id: "offer",
    labelFa: "محصول و ارزش",
    labelEn: "Offers & value",
    hintFa: "محصولات، خدمات و مزیت رقابتی",
    hintEn: "Products, services and value proposition",
    icon: Package,
  },
  {
    id: "audience",
    labelFa: "مخاطبان",
    labelEn: "Audience",
    hintFa: "مشتریان، نیازها و معیارهای تصمیم",
    hintEn: "Customers, needs and decision criteria",
    icon: Users,
  },
  {
    id: "competitors",
    labelFa: "رقبا",
    labelEn: "Competitors",
    hintFa: "رقبا و جایگزین‌هایی که می‌شناسید",
    hintEn: "Competitors and alternatives you know",
    icon: Target,
  },
  {
    id: "voice",
    labelFa: "لحن و پیام برند",
    labelEn: "Voice & messaging",
    hintFa: "شیوه بیان و پیام‌های کلیدی برند",
    hintEn: "Communication style and key messages",
    icon: MessageCircle,
  },
  {
    id: "evidence",
    labelFa: "شواهد و فایل‌ها",
    labelEn: "Evidence & files",
    hintFa: "مستندات پشتیبان و اطلاعات نیازمند بررسی",
    hintEn: "Supporting materials and open questions",
    icon: FileText,
  },
];

const initialValues: BrandProfileValues = {
  ...EMPTY_BRAND_PROFILE_FIELDS,
  website: "",
};

const MAX_TEXT_BYTES = 3 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = new Set([".txt", ".md", ".csv", ".json", ".html", ".xml", ".yaml", ".yml"]);

const inputClass =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--sky-blue-500)] focus:ring-2 focus:ring-[var(--sky-blue-500)]/15 placeholder:text-[var(--text-muted)]/70";
const labelClass = "block text-xs font-bold text-[var(--text-secondary)]";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0 space-y-2">
      <span className={labelClass}>{label}</span>
      {children}
      {hint ? <span className="block text-[11px] leading-5 text-[var(--text-muted)]">{hint}</span> : null}
    </label>
  );
}

function TextInput({
  label,
  value,
  onChange,
  placeholder,
  required,
  hint,
  type = "text",
  readOnly = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  hint?: string;
  type?: "text" | "url";
  readOnly?: boolean;
}) {
  return (
    <Field label={label + (required ? " *" : "")} hint={hint}>
      <input
        className={inputClass + (readOnly ? " cursor-not-allowed opacity-75" : "")}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        readOnly={readOnly}
        autoComplete="off"
      />
    </Field>
  );
}

function TextArea({
  label,
  value,
  onChange,
  placeholder,
  hint,
  rows = 4,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  rows?: number;
}) {
  return (
    <Field label={label} hint={hint}>
      <textarea
        className={inputClass + " min-h-28 resize-y leading-7"}
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </Field>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; labelFa: string; labelEn: string }>;
  placeholder: string;
  required?: boolean;
}) {
  const { language } = useTheme();
  const isFa = language === "fa";
  return (
    <Field label={label + (required ? " *" : "")}>
      <select required={required} className={inputClass} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {isFa ? option.labelFa : option.labelEn}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function BrandProfileForm() {
  const { language, direction } = useTheme();
  const isFa = language === "fa";
  const [values, setValues] = useState<BrandProfileValues>(initialValues);
  const [savedValues, setSavedValues] = useState<BrandProfileValues>(initialValues);
  const [profileLoadState, setProfileLoadState] = useState<BrandProfileLoadResult | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(false);
  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(null);
  const [expectedVersion, setExpectedVersion] = useState<number | null>(null);
  const [reviewedSections, setReviewedSections] = useState<BrandProfileSectionId[]>([]);
  const [savedReviewedSections, setSavedReviewedSections] = useState<BrandProfileSectionId[]>([]);
  const [profileSavedAt, setProfileSavedAt] = useState<string | null>(null);
  const [profileSourceStatus, setProfileSourceStatus] = useState<"structured" | "legacy" | null>(null);
  const [activeSection, setActiveSection] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error">("success");
  const [uploadedNames, setUploadedNames] = useState<string[]>([]);

  const applyLoadResult = useCallback((result: BrandProfileLoadResult) => {
    setProfileLoadState(result);
    if (!result.success) {
      setCanEdit(false);
      return;
    }
    setCanEdit(result.canEdit);
    if (result.profile) {
      setValues(result.profile.values);
      setSavedValues(result.profile.values);
      setSelectedBrandId(result.profile.id);
      setExpectedVersion(result.profile.version);
      setReviewedSections(result.profile.reviewedSections);
      setSavedReviewedSections(result.profile.reviewedSections);
      setProfileSavedAt(result.profile.savedAt);
      setProfileSourceStatus(result.profile.sourceStatus);
      return;
    }
    const emptyWithWebsite = { ...initialValues, website: result.website?.url ?? "" };
    setValues(emptyWithWebsite);
    setSavedValues(emptyWithWebsite);
    setSelectedBrandId(null);
    setExpectedVersion(null);
    setReviewedSections([]);
    setSavedReviewedSections([]);
    setProfileSavedAt(null);
    setProfileSourceStatus(null);
  }, []);

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    setCanEdit(false);
    setProfileLoadState(null);
    setValues(initialValues);
    setSavedValues(initialValues);
    setSelectedBrandId(null);
    setExpectedVersion(null);
    setReviewedSections([]);
    setSavedReviewedSections([]);
    setProfileSavedAt(null);
    setProfileSourceStatus(null);
    setMessage("");
    try {
      const result = await getBrandProfileAction();
      applyLoadResult(result);
    } catch {
      setProfileLoadState({
        success: false,
        code: "LOAD_FAILED",
        message: isFa ? "بارگذاری اطلاعات ذخیره‌شده انجام نشد." : "Saved profile information could not be loaded.",
      });
      setCanEdit(false);
    } finally {
      setProfileLoading(false);
    }
  }, [applyLoadResult, isFa]);

  useEffect(() => {
    let active = true;

    void getBrandProfileAction()
      .then((result) => {
        if (active) applyLoadResult(result);
      })
      .catch(() => {
        if (!active) return;
        setProfileLoadState({
          success: false,
          code: "LOAD_FAILED",
          message: "بارگذاری اطلاعات ذخیره‌شده انجام نشد. / Saved profile information could not be loaded.",
        });
        setCanEdit(false);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyLoadResult]);

  const hasUnsavedChanges =
    JSON.stringify(values) !== JSON.stringify(savedValues) ||
    JSON.stringify(reviewedSections) !== JSON.stringify(savedReviewedSections);
  const currentSection = sections[activeSection];
  const currentSectionId = currentSection.id as BrandProfileSectionId;
  const reviewedCurrentSection = reviewedSections.includes(currentSectionId);

  const sectionForField: Record<StringFieldKey, BrandProfileSectionId> = {
    brandName: "identity",
    website: "identity",
    industry: "identity",
    originCountry: "identity",
    marketScope: "market",
    targetMarkets: "market",
    primaryLanguage: "market",
    additionalLanguages: "market",
    offerName: "offer",
    offerType: "offer",
    offerDescription: "offer",
    valueProposition: "offer",
    differentiators: "offer",
    customerGroups: "audience",
    customerNeeds: "audience",
    purchaseCriteria: "audience",
    competitors: "competitors",
    competitorUrls: "competitors",
    brandTone: "voice",
    brandVoice: "voice",
    keyMessages: "voice",
    wordsToUse: "voice",
    wordsToAvoid: "voice",
    supportingEvidence: "evidence",
    informationGaps: "evidence",
  };

  const setField = (key: StringFieldKey, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    const sectionId = sectionForField[key];
    setReviewedSections((current) => current.filter((section) => section !== sectionId));
    setMessage("");
  };

  const setAlias = (index: number, value: string) => {
    setValues((current) => ({
      ...current,
      aliases: current.aliases.map((alias, aliasIndex) => aliasIndex === index ? value : alias),
    }));
    setReviewedSections((current) => current.filter((section) => section !== "identity"));
    setMessage("");
  };

  const addAlias = () => {
    setValues((current) => ({ ...current, aliases: [...current.aliases, ""] }));
    setReviewedSections((current) => current.filter((section) => section !== "identity"));
  };

  const removeAlias = (index: number) => {
    setValues((current) => ({ ...current, aliases: current.aliases.filter((_, aliasIndex) => aliasIndex !== index) }));
    setReviewedSections((current) => current.filter((section) => section !== "identity"));
  };

  const toggleCurrentSectionReview = (checked: boolean) => {
    setReviewedSections((current) => checked
      ? Array.from(new Set([...current, currentSectionId]))
      : current.filter((section) => section !== currentSectionId));
  };

  const requiredValues = [
    values.brandName,
    values.website,
    values.marketScope,
    values.originCountry,
    values.primaryLanguage,
  ];
  const completedRequired = requiredValues.filter((value) => value.trim().length > 0).length;
  const completion = Math.round((completedRequired / requiredValues.length) * 100);
  const CurrentIcon = currentSection.icon;
  const canSave = !profileLoading && canEdit && Boolean(values.website) &&
    profileLoadState?.success === true &&
    profileLoadState.status !== "website-missing" &&
    profileLoadState.status !== "website-ambiguous" &&
    profileLoadState.status !== "website-inconsistent" &&
    profileLoadState.status !== "brand-website-mismatch" &&
    profileLoadState.status !== "brand-data-inconsistent";
  

  const ingestText = async (text: string, metadata: Record<string, unknown>) => {
    if (!text.trim()) {
      throw new Error(isFa ? "محتوای متنی برای ثبت وجود ندارد." : "There is no text content to ingest.");
    }
    if (new TextEncoder().encode(text).byteLength > MAX_TEXT_BYTES) {
      throw new Error(isFa ? "حجم متن از سقف مجاز ۳ مگابایت بیشتر است." : "Text exceeds the 3 MB limit.");
    }

    const response = await fetch("/api/v1/ingest/document", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        metadata: {
          ...metadata,
          locale: language,
          brandName: values.brandName.trim(),
          website: values.website.trim(),
          contextSource: "user-provided",
        },
      }),
    });
    const body = await response.json().catch(() => ({}));

    if (!response.ok || body.success !== true || Number(body.failedChunks ?? 0) > 0) {
      if (body.code === "DOCUMENT_REPLACEMENT_FAILED") {
        const preserved = body.preservationStatus === "preserved";
        throw new Error(
          preserved
            ? isFa
              ? "جایگزینی سند انجام نشد، اما نسخه قبلی حفظ شده است. محتوا را بررسی کنید و دوباره تلاش کنید."
              : "The replacement failed, but the previous document is preserved. Review the content and retry."
            : isFa
              ? "وضعیت نهایی جایگزینی سند تأیید نشد. صفحه را تازه‌سازی کنید و پیش از تلاش مجدد وضعیت فعلی سند را بررسی کنید."
              : "The replacement outcome could not be confirmed. Reload this page and verify the current document before retrying.",
        );
      }
      if (body.rolledBack) {
        throw new Error(
          isFa
            ? "ثبت کامل انجام نشد و نسخه قبلی حفظ شد. پس از بررسی محتوا دوباره تلاش کنید."
            : "The replacement was not completed; the previous version is preserved. Review the content and retry.",
        );
      }
      if (Number(body.failedChunks ?? 0) > 0) {
        throw new Error(
          isFa
            ? "ثبت محتوا ناقص بود؛ " + (body.processedChunks ?? 0) + " بخش ثبت و " + body.failedChunks + " بخش ناموفق شد."
            : "Content ingestion was partial: " + (body.processedChunks ?? 0) + " chunks were stored and " + body.failedChunks + " failed.",
        );
      }
      throw new Error(body.error || (isFa ? "ثبت محتوا انجام نشد." : "Content ingestion failed."));
    }
    return body;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave || !hasUnsavedChanges) return;
    setBusy(true);
    setMessage("");
    try {
      const requiredFields: Array<{ value: string; section: number; labelFa: string; labelEn: string }> = [
        { value: values.brandName, section: 0, labelFa: "نام برند", labelEn: "Brand name" },
        { value: values.website, section: 0, labelFa: "وب‌سایت اصلی", labelEn: "Primary website" },
        { value: values.originCountry, section: 0, labelFa: "کشور محل تأسیس", labelEn: "Country of establishment" },
        { value: values.marketScope, section: 1, labelFa: "محدوده بازار هدف", labelEn: "Target market scope" },
        { value: values.primaryLanguage, section: 1, labelFa: "زبان اصلی برند", labelEn: "Primary brand language" },
      ];
      const missingField = requiredFields.find((field) => !field.value.trim());
      if (missingField) {
        setActiveSection(missingField.section);
        throw new Error(
          isFa
            ? "لطفاً فیلد «" + missingField.labelFa + "» را تکمیل کنید."
            : "Please complete the " + missingField.labelEn + " field.",
        );
      }

      const { website, ...profileFields } = values;
      if (
        !profileLoadState?.success ||
        !profileLoadState.website ||
        website !== profileLoadState.website.url
      ) {
        throw new Error(
          isFa
            ? "وب‌سایت فضای کاری تغییر کرده است. صفحه را تازه‌سازی کنید و دوباره تلاش کنید."
            : "The Workspace website context changed. Reload this page before saving.",
        );
      }
      const result = await saveBrandProfileAction({
        brandId: selectedBrandId,
        expectedVersion,
        values: {
          ...profileFields,
          aliases: profileFields.aliases.map((alias) => alias.trim()).filter(Boolean),
        },
        reviewedSections,
      });

      if (!result.success) {
        setMessageKind("error");
        setMessage(result.message);
        return;
      }

      setValues(result.profile.values);
      setSavedValues(result.profile.values);
      setSelectedBrandId(result.profile.id);
      setExpectedVersion(result.profile.version);
      setReviewedSections(result.profile.reviewedSections);
      setSavedReviewedSections(result.profile.reviewedSections);
      setProfileSavedAt(result.profile.savedAt);
      setProfileSourceStatus(result.profile.sourceStatus);
      setProfileLoadState((current) => {
        if (!current?.success || !current.website) return current;
        const nextBrand = {
          id: result.profile.id,
          name: result.profile.values.brandName,
          version: result.profile.version,
        };
        const existingBrandIndex = current.brands.findIndex((brand) => brand.id === result.profile.id);
        const brands = existingBrandIndex === -1
          ? [...current.brands, nextBrand]
          : current.brands.map((brand, index) => index === existingBrandIndex ? nextBrand : brand);
        return {
          ...current,
          status: "ready",
          canEdit: true,
          brands,
          profile: result.profile,
        };
      });
      setMessageKind("success");
      setMessage(
        isFa
          ? "پروفایل برند با موفقیت ذخیره شد. وضعیت تأیید بخش‌ها نیز ثبت شد."
          : "The Brand profile was saved. Your section review confirmations were recorded.",
      );
    } catch (error) {
      setMessageKind("error");
      setMessage(error instanceof Error ? error.message : isFa ? "خطای پیش‌بینی‌نشده رخ داد." : "An unexpected error occurred.");
    } finally {
      setBusy(false);
    }
  };

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    setBusy(true);
    setMessage("");
    try {
      for (const file of files) {
        const extension = "." + (file.name.split(".").pop()?.toLowerCase() ?? "");
        if (!ACCEPTED_EXTENSIONS.has(extension)) {
          throw new Error(
            isFa
              ? "قالب " + file.name + " پشتیبانی نمی‌شود؛ فقط فایل متنی انتخاب کنید."
              : file.name + " is not supported. Choose a text-based file.",
          );
        }
        if (file.size > MAX_TEXT_BYTES) {
          throw new Error(isFa ? "حجم " + file.name + " از ۳ مگابایت بیشتر است." : file.name + " exceeds 3 MB.");
        }

        await ingestText(await file.text(), {
          source: "brand-profile-file",
          documentType: "brand-supporting-document",
          originalFilename: file.name,
          contentType: file.type || "text/plain",
        });
        setUploadedNames((current) => (current.includes(file.name) ? current : [...current, file.name]));
      }
      setMessageKind("success");
      setMessage(isFa ? "متن فایل‌های انتخاب‌شده به مخزن دانش افزوده شد." : "The selected file text was added to the knowledge store.");
    } catch (error) {
      setMessageKind("error");
      setMessage(error instanceof Error ? error.message : isFa ? "بارگذاری فایل انجام نشد." : "File upload failed.");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  };

  const marketOptions = [
    { value: "global", labelFa: "جهانی", labelEn: "Global" },
    { value: "domestic-international", labelFa: "بازار اصلی همراه با مشتریان بین‌المللی", labelEn: "Primary market plus international customers" },
    { value: "national", labelFa: "کشوری", labelEn: "National" },
    { value: "regional", labelFa: "منطقه‌ای", labelEn: "Regional" },
    { value: "local", labelFa: "محلی", labelEn: "Local" },
  ];
  const languageOptions = [
    { value: "fa", labelFa: "فارسی", labelEn: "Persian" },
    { value: "en", labelFa: "انگلیسی", labelEn: "English" },
    { value: "ar", labelFa: "عربی", labelEn: "Arabic" },
    { value: "de", labelFa: "آلمانی", labelEn: "German" },
    { value: "fr", labelFa: "فرانسوی", labelEn: "French" },
    { value: "es", labelFa: "اسپانیایی", labelEn: "Spanish" },
    { value: "tr", labelFa: "ترکی", labelEn: "Turkish" },
    { value: "other", labelFa: "زبان دیگر", labelEn: "Other" },
  ];
  const offerOptions = [
    { value: "physical", labelFa: "محصول فیزیکی", labelEn: "Physical product" },
    { value: "digital", labelFa: "محصول دیجیتال", labelEn: "Digital product" },
    { value: "service", labelFa: "خدمت", labelEn: "Service" },
    { value: "mixed", labelFa: "ترکیبی", labelEn: "Mixed" },
  ];
  const toneOptions = [
    { value: "professional", labelFa: "حرفه‌ای", labelEn: "Professional" },
    { value: "friendly", labelFa: "صمیمی و دوستانه", labelEn: "Friendly" },
    { value: "formal", labelFa: "رسمی", labelEn: "Formal" },
    { value: "bold", labelFa: "جسور و پیشرو", labelEn: "Bold" },
    { value: "educational", labelFa: "آموزشی و راهنما", labelEn: "Educational" },
    { value: "playful", labelFa: "خلاق و بازیگوش", labelEn: "Playful" },
  ];

  const t = (fa: string, en: string) => (isFa ? fa : en);

  return (
    <div className="space-y-6 pb-10 text-start" dir={direction}>
      <header className="relative overflow-hidden rounded-[28px] border border-[var(--border)] bg-[var(--card)] p-5 md:p-7">
        <div className="pointer-events-none absolute -end-16 -top-20 h-56 w-56 rounded-full bg-[var(--sky-blue-500)]/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 start-1/3 h-48 w-48 rounded-full bg-[var(--orange-500)]/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--sky-blue-500)]/25 bg-[var(--sky-blue-500)]/10 px-3 py-1.5 text-[10px] font-bold text-[var(--sky-blue-500)]">
              <Building2 size={13} aria-hidden="true" />
              {t("مرکز اطلاعات برند", "Brand context workspace")}
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-black tracking-tight text-[var(--text-primary)] md:text-3xl">
                {t("برند شما", "Your brand")}
              </h1>
              <p className="max-w-2xl text-sm leading-7 text-[var(--text-secondary)]">
                {t(
                  "اطلاعات کسب‌وکار و برندتان را یک‌بار ثبت و در طول زمان به‌روزرسانی کنید تا قابلیت‌های مختلف داشبورد از زمینه مشترک و سازگار استفاده کنند.",
                  "Create and maintain your business context once, so dashboard capabilities can work from the same consistent brand information.",
                )}
              </p>
            </div>
          </div>
          <div className="relative flex min-w-[220px] items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--background)]/70 p-4">
            <div className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[var(--sky-blue-500)]/10 text-[var(--sky-blue-500)]">
              <span className="text-lg font-black tabular-nums">{completion}%</span>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-extrabold text-[var(--text-primary)]">{t("اطلاعات پایه", "Core information")}</p>
              <p className="text-[11px] leading-5 text-[var(--text-muted)]">
                {t(completedRequired + " مورد از ۵ مورد ضروری", completedRequired + " of 5 required fields")}
              </p>
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
                <div className="h-full rounded-full bg-[var(--sky-blue-500)] transition-all" style={{ width: completion + "%" }} />
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <main className="min-w-0">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[var(--text-primary)]">
                  {profileLoading
                    ? t("در حال بارگذاری اطلاعات ذخیره‌شده...", "Loading saved profile...")
                    : hasUnsavedChanges
                      ? t("تغییرات ذخیره‌نشده", "Unsaved changes")
                      : profileSourceStatus === "legacy"
                        ? t("اطلاعات قبلی بارگذاری شد؛ منشأ برخی فیلدها ثبت نشده است", "Existing profile loaded; some field provenance is unavailable")
                        : expectedVersion !== null
                          ? t("نسخه ذخیره‌شده " + expectedVersion, "Saved version " + expectedVersion)
                          : t("هنوز پروفایل برندی ثبت نشده است", "No Brand profile saved yet")}
                </p>
                <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                  {profileSavedAt
                    ? t("آخرین ذخیره: " + new Date(profileSavedAt).toLocaleString("fa-IR"), "Last saved: " + new Date(profileSavedAt).toLocaleString("en-US"))
                    : t("پس از تکمیل اطلاعات پایه، می‌توانید اولین نسخه را ثبت کنید.", "Complete the required fields to create the first saved profile.")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadProfile()}
                  disabled={profileLoading || busy || hasUnsavedChanges}
                  className="rounded-lg border border-[var(--border)] px-3 py-2 text-[10px] font-bold text-[var(--text-secondary)] hover:bg-[var(--muted-surface)] disabled:opacity-40"
                >
                  {t("بارگذاری مجدد", "Reload saved")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setValues(savedValues);
                    setReviewedSections(savedReviewedSections);
                    setMessage("");
                  }}
                  disabled={!hasUnsavedChanges || busy}
                  className="rounded-lg border border-[var(--border)] px-3 py-2 text-[10px] font-bold text-[var(--text-secondary)] hover:bg-[var(--muted-surface)] disabled:opacity-40"
                >
                  {t("لغو تغییرات", "Discard changes")}
                </button>
              </div>
            </div>


            {profileLoadState && (!profileLoadState.success || profileLoadState.status !== "ready" && profileLoadState.status !== "empty") && (
              <div role="status" className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-xs leading-6 text-[var(--text-secondary)]">
                {profileLoadState.message || (profileLoadState.success ? profileLoadState.status : profileLoadState.message)}
              </div>
            )}

            {profileLoadState?.success &&
              (profileLoadState.status === "ready" || profileLoadState.status === "empty") &&
              !canEdit && (
              <p className="rounded-xl border border-[var(--border)] bg-[var(--background)]/60 p-3 text-[11px] leading-6 text-[var(--text-muted)]">
                {t("دسترسی شما فقط مشاهده است. برای تغییر پروفایل باید مدیر فضای کاری باشید.", "Your access is read-only. A Workspace administrator is required to edit this profile.")}
              </p>
            )}

            <nav aria-label={t("بخش‌های پروفایل برند", "Brand profile sections")} className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
              {sections.map((section, index) => {
                const Icon = section.icon;
                const isActive = activeSection === index;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setActiveSection(index)}
                    aria-current={isActive ? "step" : undefined}
                    className={
                      "flex min-w-0 items-center gap-3 rounded-2xl border px-3 py-3 text-start transition " +
                      (isActive
                        ? "border-[var(--sky-blue-500)]/40 bg-[var(--sky-blue-500)]/10"
                        : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--sky-blue-500)]/25 hover:bg-[var(--muted-surface)]/30")
                    }
                  >
                    <span className={"grid h-9 w-9 shrink-0 place-items-center rounded-xl " + (isActive ? "bg-[var(--sky-blue-500)]/15 text-[var(--sky-blue-500)]" : "bg-[var(--muted-surface)] text-[var(--text-muted)]")}>
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className={"block truncate text-xs font-extrabold " + (isActive ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]")}>
                        {t(section.labelFa, section.labelEn)}
                      </span>
                      <span className="mt-1 block truncate text-[10px] text-[var(--text-muted)]">
                        {t(section.hintFa, section.hintEn)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </nav>

            <section className="overflow-hidden rounded-[26px] border border-[var(--border)] bg-[var(--card)]">
              <div className="flex items-start gap-3 border-b border-[var(--border)] px-5 py-5 md:px-7">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--sky-blue-500)]/10 text-[var(--sky-blue-500)]">
                  <CurrentIcon size={20} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-black text-[var(--text-primary)] md:text-lg">
                    {t(currentSection.labelFa, currentSection.labelEn)}
                  </h2>
                  <p className="mt-1 text-xs leading-6 text-[var(--text-muted)]">
                    {t(currentSection.hintFa, currentSection.hintEn)}
                  </p>
                </div>
                <span className="ms-auto shrink-0 rounded-full border border-[var(--border)] px-2.5 py-1 text-[10px] font-bold text-[var(--text-muted)]">
                  {activeSection + 1} / {sections.length}
                </span>
              </div>

              <fieldset
                disabled={!canEdit || profileLoading || busy}
                className="min-w-0 space-y-6 border-0 p-5 md:p-7"
              >
                {currentSection.id === "identity" && (
                  <>
                    <div className="grid gap-5 md:grid-cols-2">
                      <TextInput
                        label={t("نام اصلی برند", "Primary brand name")}
                        value={values.brandName}
                        onChange={(value) => setField("brandName", value)}
                        placeholder={t("نامی که مشتریان با آن شما را می‌شناسند", "The name customers know you by")}
                        required
                      />
                      <TextInput
                        label={t("وب‌سایت اصلی", "Primary website")}
                        value={values.website}
                        onChange={(value) => setField("website", value)}
                        placeholder="https://example.com"
                        type="url"
                        required
                        readOnly
                        hint={t("نشانی از وب‌سایت ثبت‌شده همین فضای کاری خوانده می‌شود و در این صفحه قابل تغییر نیست.", "This address comes from the website registered to this Workspace and cannot be changed here.")}
                      />
                      <TextInput
                        label={t("حوزه یا صنعت فعالیت", "Industry or category")}
                        value={values.industry}
                        onChange={(value) => setField("industry", value)}
                        placeholder={t("مثلاً آموزش، نرم‌افزار، خرده‌فروشی", "e.g. education, software, retail")}
                      />
                      <TextInput
                        label={t("کشور محل تأسیس یا استقرار اصلی", "Country of establishment or primary base")}
                        value={values.originCountry}
                        onChange={(value) => setField("originCountry", value)}
                        placeholder={t("نام کشور", "Country name")}
                        required
                      />
                    </div>

                    <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--background)]/50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold text-[var(--text-primary)]">{t("نام‌های جایگزین برند", "Brand aliases")}</h3>
                          <p className="mt-1 text-[11px] leading-5 text-[var(--text-muted)]">
                            {t("نام‌های دیگر، شکل‌های نوشتاری یا نام‌های تجاری همین برند را وارد کنید.", "Add alternate spellings or trade names for this same brand.")}
                          </p>
                        </div>
                        <button type="button" onClick={addAlias} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-[11px] font-bold text-[var(--sky-blue-500)] hover:bg-[var(--muted-surface)]">
                          <Plus size={14} aria-hidden="true" />
                          {t("افزودن نام", "Add alias")}
                        </button>
                      </div>
                      <div className="space-y-2">
                        {values.aliases.map((alias, index) => (
                          <div key={index} className="flex items-center gap-2">
                            <input
                              className={inputClass}
                              value={alias}
                              onChange={(event) => setAlias(index, event.target.value)}
                              placeholder={t("نام جایگزین برند", "Alternate brand name")}
                            />
                            {values.aliases.length > 1 ? (
                              <button type="button" onClick={() => removeAlias(index)} aria-label={t("حذف نام جایگزین", "Remove alias")} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:border-rose-500/30 hover:text-rose-400">
                                <Trash2 size={15} aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                      <p className="text-[10px] text-[var(--text-muted)]">{t("نام‌های جایگزین، برند مستقل جدید ایجاد نمی‌کنند.", "Aliases do not create separate Brand entities.")}</p>
                    </div>
                  </>
                )}

                {currentSection.id === "market" && (
                  <div className="grid gap-5 md:grid-cols-2">
                    <SelectField
                      label={t("محدوده بازار هدف", "Target market scope")}
                      value={values.marketScope}
                      onChange={(value) => setField("marketScope", value)}
                      placeholder={t("محدوده فعالیت را انتخاب کنید", "Choose your market scope")}
                      options={marketOptions}
                      required
                    />
                    <SelectField
                      label={t("زبان اصلی برند", "Primary brand language")}
                      value={values.primaryLanguage}
                      onChange={(value) => setField("primaryLanguage", value)}
                      placeholder={t("زبان اصلی را انتخاب کنید", "Choose the primary language")}
                      options={languageOptions}
                      required
                    />
                    <div className="md:col-span-2">
                      <TextArea
                        label={t("کشورها و بازارهای هدف", "Target countries and markets")}
                        value={values.targetMarkets}
                        onChange={(value) => setField("targetMarkets", value)}
                        placeholder={t("کشورها، استان‌ها یا شهرهایی که در آن‌ها فعالیت دارید یا مشتری جذب می‌کنید", "Countries, regions or cities where you operate or acquire customers")}
                        rows={3}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <TextInput
                        label={t("زبان‌های دیگر", "Additional languages")}
                        value={values.additionalLanguages}
                        onChange={(value) => setField("additionalLanguages", value)}
                        placeholder={t("زبان‌های دیگر وب‌سایت یا ارتباط با مشتری", "Other website or customer communication languages")}
                      />
                    </div>
                  </div>
                )}

                {currentSection.id === "offer" && (
                  <div className="grid gap-5 md:grid-cols-2">
                    <TextInput
                      label={t("نام محصول یا خدمت اصلی", "Primary product or service name")}
                      value={values.offerName}
                      onChange={(value) => setField("offerName", value)}
                      placeholder={t("اختیاری؛ می‌توانید بعداً تکمیل کنید", "Optional; you can add this later")}
                    />
                    <SelectField
                      label={t("نوع پیشنهاد", "Offer type")}
                      value={values.offerType}
                      onChange={(value) => setField("offerType", value)}
                      placeholder={t("انتخاب نوع", "Choose a type")}
                      options={offerOptions}
                    />
                    <div className="md:col-span-2">
                      <TextArea
                        label={t("شرح محصول یا خدمت و مسئله‌ای که حل می‌کند", "Offer description and problem it solves")}
                        value={values.offerDescription}
                        onChange={(value) => setField("offerDescription", value)}
                        placeholder={t("چه چیزی ارائه می‌کنید و برای مشتری چه مسئله‌ای را حل می‌کنید؟", "What do you offer, and what customer problem does it solve?")}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <TextArea
                        label={t("ارزش پیشنهادی اصلی", "Core value proposition")}
                        value={values.valueProposition}
               
... (output truncated, full output saved to: /mnt/files/.composio/output/bash_most_stdout.txt)
Run 'cat /mnt/files/.composio/output/bash_most_stdout.txt' to view the full output, or use 'head -n 100 /mnt/files/.composio/output/bash_most_stdout.txt' / 'tail -n 100 /mnt/files/.composio/output/bash_most_stdout.txt' to view parts of it.