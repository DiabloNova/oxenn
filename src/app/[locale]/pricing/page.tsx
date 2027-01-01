"use client";

import React, { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/Card";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Dialog } from "@/components/Dialog";
import { Check, ChevronRight } from "lucide-react";
import { getValidatedPricingPlanId } from "@/services/pricing/plan-selection";

type PricingPlan = {
  id: string;
  price: number;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  featuresFa: string[];
  featuresEn: string[];
  detailsPending?: boolean;
};

const PRICING_PLANS: PricingPlan[] = [
  {
    id: "free",
    price: 0,
    titleFa: "رایگان",
    titleEn: "Free",
    descriptionFa: "برای آشنایی با امکانات پایه اوژن و شروع محدود",
    descriptionEn: "Explore Oxenn's core experience with a limited monthly allowance.",
    featuresFa: [
      "۱ کاربر",
      "۱ برند و ۱ پروژه",
      "۵ کلیدواژه",
      "۲ پرامپت",
      "۱۵ مشاهده در ماه",
      "۲٬۰۰۰ توکن در ماه",
    ],
    featuresEn: [
      "1 user",
      "1 brand and 1 project",
      "5 keywords",
      "2 prompts",
      "15 observations per month",
      "2,000 tokens per month",
    ],
  },
  {
    id: "personal",
    price: 5_500_000,
    titleFa: "شخصی",
    titleEn: "Personal",
    descriptionFa: "برای یک برند و استفاده روزمره توسط افراد و کسب‌وکارهای کوچک",
    descriptionEn: "For an individual or a small business managing one brand.",
    featuresFa: [
      "۲ کاربر",
      "۱ برند و ۱ پروژه",
      "۵۰ کلیدواژه",
      "۲۵ پرامپت",
      "۵۰۰ مشاهده در ماه",
      "۱۰ خزش در روز",
      "۲۵۰٬۰۰۰ توکن در ماه",
    ],
    featuresEn: [
      "2 users",
      "1 brand and 1 project",
      "50 keywords",
      "25 prompts",
      "500 observations per month",
      "10 crawl jobs per day",
      "250,000 tokens per month",
    ],
  },
  {
    id: "growth",
    price: 8_500_000,
    titleFa: "در حال رشد",
    titleEn: "Growing",
    descriptionFa: "برای کسب‌وکارهایی که به ظرفیت بیشتر برای توسعه حضور دیجیتال نیاز دارند",
    descriptionEn: "For businesses expanding their digital presence and usage.",
    featuresFa: [],
    featuresEn: [],
    detailsPending: true,
  },
  {
    id: "business",
    price: 24_000_000,
    titleFa: "تجاری",
    titleEn: "Business",
    descriptionFa: "برای کسب‌وکارهایی با نیازهای گسترده‌تر در تحلیل و بهینه‌سازی",
    descriptionEn: "For businesses with broader analysis and optimization needs.",
    featuresFa: ["قیمت اشتراک ماهانه مشخص", "ظرفیت و سهمیه‌های اختصاصی این سطح در حال نهایی‌سازی است"],
    featuresEn: ["Published monthly subscription price", "Plan-specific usage allowances are being finalized"],
    detailsPending: true,
  },
  {
    id: "professional",
    price: 48_000_000,
    titleFa: "حرفه‌ای",
    titleEn: "Professional",
    descriptionFa: "برای تیم‌هایی با استفاده حرفه‌ای و دامنه فعالیت گسترده‌تر",
    descriptionEn: "For teams with professional workflows and broader operations.",
    featuresFa: ["قیمت اشتراک ماهانه مشخص", "ظرفیت و سهمیه‌های اختصاصی این سطح در حال نهایی‌سازی است"],
    featuresEn: ["Published monthly subscription price", "Plan-specific usage allowances are being finalized"],
    detailsPending: true,
  },
  {
    id: "agency",
    price: 75_000_000,
    titleFa: "آژانس‌ها",
    titleEn: "Agencies",
    descriptionFa: "برای آژانس‌هایی که خدمات دیجیتال را برای چند برند مدیریت می‌کنند",
    descriptionEn: "For agencies managing digital services across multiple brands.",
    featuresFa: ["قیمت اشتراک ماهانه مشخص", "ظرفیت و سهمیه‌های اختصاصی این سطح در حال نهایی‌سازی است"],
    featuresEn: ["Published monthly subscription price", "Plan-specific usage allowances are being finalized"],
    detailsPending: true,
  },
];

export default function PricingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language, direction } = useTheme();
  const { session } = useAuth();
  const isRtl = language === "fa";

  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [workspaceName, setWorkspaceName] = useState("");
  const [targetDomain, setTargetDomain] = useState("");
  const [isCreatingWorkspace, setIsCreatingWorkspace] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const createTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (createTimerRef.current !== null) {
      clearTimeout(createTimerRef.current);
      createTimerRef.current = null;
    }
  }, []);

  const formatPrice = (price: number) =>
    new Intl.NumberFormat(isRtl ? "fa-IR" : "en-US").format(price);

  const handlePlanSelection = React.useCallback((planId: string) => {
    if (session.status === "loading") return;
    setSelectedPlan(planId);

    if (session.status !== "authenticated") {
      setIsAuthOpen(true);
    } else {
      setIsWorkspaceOpen(true);
    }
  }, [session.status]);

  useEffect(() => {
    const planParam = getValidatedPricingPlanId(searchParams?.get("plan"), PRICING_PLANS);
    if (planParam && session.status !== "loading") {
      queueMicrotask(() => handlePlanSelection(planParam));
    }
  }, [searchParams, handlePlanSelection, session.status]);

  const handleWorkspaceClose = () => {
    if (createTimerRef.current !== null) {
      clearTimeout(createTimerRef.current);
      createTimerRef.current = null;
    }
    setIsCreatingWorkspace(false);
    setIsWorkspaceOpen(false);
  };

  const handleWorkspaceCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingWorkspace || !workspaceName.trim() || !targetDomain.trim()) return;

    setIsCreatingWorkspace(true);

    createTimerRef.current = setTimeout(() => {
      createTimerRef.current = null;
      setIsCreatingWorkspace(false);
      setIsWorkspaceOpen(false);

      if (typeof window !== "undefined" && (window as unknown as { dataLayer?: Array<Record<string, unknown>> }).dataLayer) {
        (window as unknown as { dataLayer: Array<Record<string, unknown>> }).dataLayer.push({
          event: "pricing_plan_selected",
          plan: selectedPlan,
          domain: targetDomain
        });
      }

      router.push(`/${language}/dashboard?workspace=${encodeURIComponent(workspaceName)}`);
    }, 1500);
  };

  const strings = {
    eyebrow: isRtl ? "پلن‌ها و تعرفه‌ها" : "PLANS & PRICING",
    title: isRtl ? "پلن مناسب کسب‌وکارت را انتخاب کن" : "Choose the right plan for your business",
    subtitle: isRtl
      ? "تنظیم خدمات و تحلیل میزان دیده‌شدن برند در مدل‌های زبانی، با طرح‌هایی متناسب با اندازه کسب‌وکار شما."
      : "Start measuring and optimizing your LLM footprint. Choose the subscription matching your scale.",

    // Plans Copy
    freeTitle: isRtl ? "طرح رایگان" : "Free",
    freePrice: "0",
    freeDesc: isRtl ? "برای آشنایی اولیه با ساختار سایت و بررسی محدود آن" : "Perfect for initial audit evaluations",
    freeFeatures: isRtl
      ? ["بررسی تعداد محدودی دامنه", "شاخص دیده‌شدن پایه", "خلاصه گزارش‌های آماری"]
      : ["Limited brand audits", "Basic visibility scoring", "Historical overview summaries"],

    proTitle: isRtl ? "طرح حرفه‌ای" : "Professional",
    proPrice: isRtl ? "۱,۵۰۰,۰۰۰" : "49",
    proDesc: isRtl ? "برای رشد مستمر و پایش دائم دیده‌شدن" : "For growing startups & active brands",
    proFeatures: isRtl
      ? ["پایش مداوم و خودکار", "گزارش‌های پیشرفته PDF", "تحلیل پیشرفته با استفاده از مدل جمینای (Gemini)", "دسترسی به ۲ فضای کاری مجزا"]
      : ["Continuous brand monitoring", "Advanced PDF export reports", "Google Gemini insights access", "Up to 2 active brand workspaces"],

    entTitle: isRtl ? "طرح سازمانی" : "Enterprise",
    entPrice: isRtl ? "تماس بگیرید" : "Custom",
    entDesc: isRtl ? "برای برندهای بزرگ سازمانی و هلدینگ‌ها" : "For large scale holding groups & agencies",
    entFeatures: isRtl
      ? ["تعداد نامحدود فضاهای کاری", "دسترسی کامل اعضای تیم", "دسترسی کامل به رابط برنامه‌نویسی (API) و پروتکل ارتباط با زمینه مدل (MCP)", "پشتیبانی ۲۴ ساعته اختصاصی"]
      : ["Unlimited active brands", "Multi-seat team workspace access", "Full REST API & MCP Server access", "Dedicated priority support agent"],

    currency: isRtl ? "تومان / ماه" : "Toman / mo",
    ctaFree: isRtl ? "شروع رایگان" : "Start Free Trial",
    ctaPro: isRtl ? "ارتقا به حرفه‌ای" : "Upgrade to Pro",
    ctaEnt: isRtl ? "ارتباط با پشتیبانی" : "Contact Sales",
    detailsPending: isRtl
      ? "جزئیات سهمیه این پلن در حال نهایی‌سازی است."
      : "Plan-specific allowances are being finalized.",

    // Modals
    registerTitle: isRtl ? "🔐 ثبت‌نام و فعال‌سازی اشتراک" : "🔐 Register to Activate Plan",
    registerDesc: isRtl
      ? "برای اعمال تغییرات مجوز اشتراک، ابتدا حساب کاربری سازمانی خود را فعال کنید."
      : "Please create your corporate account first to activate your selected billing license.",
    registerBtn: isRtl ? "ثبت‌نام و ادامه خرید" : "Create Account & Continue",

    workspaceTitle: isRtl ? "⚡ راه‌اندازی فوری فضای کاری جدید" : "⚡ Setup Your Premium Workspace",
    workspaceDesc: isRtl
      ? "مشخصات و دامنه وب‌سایت اصلی سازمان خود را برای شروع پایش دائم سیستم وارد کنید."
      : "Input your primary audited domain and brand name to launch your dedicated monitoring space.",
    workspaceNameLabel: isRtl ? "نام برند در فضای کاری" : "Workspace / Brand Name",
    targetDomainLabel: isRtl ? "آدرس وب‌سایت سازمان (دامنه)" : "Target Web Domain URL",
    workspaceBtn: isRtl ? "ایجاد فضا و ورود به داشبورد" : "Provision Workspace & Enter Dashboard"
  };

  return (
    <div className="min-h-screen relative overflow-hidden text-[var(--foreground)] py-12 px-4 sm:px-6 lg:px-8" dir={direction}>
      <div className="ambient-bg fixed inset-0 -z-10" aria-hidden="true">
        <div className="ambient-orb orb-1" />
        <div className="ambient-orb orb-2" />
      </div>

      <main className="max-w-7xl mx-auto space-y-12 animate-fade-in text-center">
        <header className="space-y-4 max-w-3xl mx-auto">
          <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest text-[var(--sky-blue-500)] border border-[var(--sky-blue-500)]/20 bg-[var(--sky-blue-500)]/5 inline-block">
            {strings.eyebrow}
          </span>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-gradient-brand leading-tight font-display">
            {strings.title}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl mx-auto">
            {strings.subtitle}
          </p>
        </header>

        <section aria-label={isRtl ? "تعرفه پلن‌ها" : "Plan pricing"} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-stretch">
          {PRICING_PLANS.map((plan) => {
            const title = isRtl ? plan.titleFa : plan.titleEn;
            const description = isRtl ? plan.descriptionFa : plan.descriptionEn;
            const features = isRtl ? plan.featuresFa : plan.featuresEn;
            const isFree = plan.price === 0;
            const ctaLabel =
              plan.id === "free"
                ? strings.ctaFree
                : plan.id === "agency"
                  ? strings.ctaEnt
                  : strings.ctaPro;

            return (
              <Card key={plan.id} className="border border-[var(--border)] bg-[var(--card)] backdrop-blur-md hover:border-sky-500/30 transition-all duration-300 flex flex-col text-start">
                <CardHeader className="pb-4">
                  <CardTitle className="text-xl font-black text-[var(--text-primary)]">{title}</CardTitle>
                  <CardDescription className="text-xs leading-relaxed min-h-10">{description}</CardDescription>
                  <div className="pt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] font-display tabular-nums">
                      {isFree ? strings.freePrice : formatPrice(plan.price)}
                    </span>
                    {!isFree && <span className="text-xs text-[var(--text-muted)] font-bold">{strings.currency}</span>}
                  </div>
                </CardHeader>

                <CardContent className="pt-0 flex-1 flex flex-col justify-between gap-6">
                  <div>
                    {features.length > 0 && (
                      <ul className="space-y-3 text-xs text-[var(--text-secondary)] font-semibold border-t border-[var(--border)] pt-4">
                        {features.map((feature) => (
                          <li key={feature} className="flex items-start gap-2">
                            <Check size={14} className="text-emerald-500 shrink-0 mt-0.5" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {plan.detailsPending && (
                      <p className="mt-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
                        {strings.detailsPending}
                      </p>
                    )}
                  </div>

                  <Button
                    variant={plan.id === "personal" ? "primary" : "outline"}
                    onClick={() => handlePlanSelection(plan.id)}
                    disabled={session.status === "loading"}
                    className="w-full mt-2 py-3 rounded-xl text-xs font-black gap-2 flex items-center justify-center cursor-pointer"
                  >
                    <span>{ctaLabel}</span>
                    <ChevronRight size={14} className={isRtl ? "rotate-180" : ""} />
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </section>

        <p className="text-[11px] text-[var(--text-muted)] leading-relaxed max-w-3xl mx-auto">
          {isRtl
            ? "قیمت‌ها به تومان و به‌صورت ماهانه درج شده‌اند. سهمیه‌های دقیق پلن‌های بالاتر پس از نهایی‌شدن ظرفیت هر سطح اعلام می‌شوند."
            : "All prices are shown in Toman per month. Exact usage allowances for higher tiers will be published once their capacities are finalized."}
        </p>
      </main>

      <Dialog isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} title={strings.registerTitle}>
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{strings.registerDesc}</p>
          <div className="flex items-center justify-end gap-3 border-t border-[var(--border)] pt-4">
            <Button variant="outline" type="button" onClick={() => setIsAuthOpen(false)}>
              {isRtl ? "انصراف" : "Cancel"}
            </Button>
            <Button
              variant="primary"
              type="button"
              onClick={() => {
                setIsAuthOpen(false);
                const returnTo = `/${language}/pricing?plan=${encodeURIComponent(selectedPlan ?? "free")}`;
                router.push(`/${language}/register?returnTo=${encodeURIComponent(returnTo)}`);
              }}
            >
              {strings.registerBtn}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog isOpen={isWorkspaceOpen} onClose={handleWorkspaceClose} title={strings.workspaceTitle}>
        <form onSubmit={handleWorkspaceCreate} className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{strings.workspaceDesc}</p>
          <Input
            label={strings.workspaceNameLabel}
            placeholder={isRtl ? "مثال: نام برند شما" : "e.g. Your brand name"}
            value={workspaceName}
            onChange={(e) => setWorkspaceName(e.target.value)}
            disabled={isCreatingWorkspace}
            required
          />
          <Input
            label={strings.targetDomainLabel}
            placeholder="example.com"
            value={targetDomain}
            onChange={(e) => setTargetDomain(e.target.value)}
            disabled={isCreatingWorkspace}
            required
          />
          <div className="flex items-center gap-3 justify-end pt-4 border-t border-[var(--border)]">
            <Button variant="outline" type="button" onClick={handleWorkspaceClose} disabled={isCreatingWorkspace}>
              {isRtl ? "انصراف" : "Cancel"}
            </Button>
            <Button
              variant="primary"
              type="submit"
              disabled={isCreatingWorkspace || !workspaceName.trim() || !targetDomain.trim()}
            >
              {isCreatingWorkspace
                ? (isRtl ? "در حال آماده‌سازی..." : "Preparing...")
                : strings.workspaceBtn}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
