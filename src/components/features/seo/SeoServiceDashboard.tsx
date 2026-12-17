"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTheme } from "@/components/ThemeProvider";
import { getTechnicalSeoDashboardAction } from "@/app/actions/technical-seo";
import {
  Activity,
  ArrowUpRight,
  FileText,
  Globe,
  Search,
  Settings,
  ShieldCheck,
  Clock3,
} from "lucide-react";

type SeoTabId = "overview" | "search-pages" | "crawls" | "visits" | "logs" | "settings";

const tabs: Array<{
  id: SeoTabId;
  labelFa: string;
  labelEn: string;
  icon: typeof Search;
}> = [
  { id: "overview", labelFa: "نمای کلی", labelEn: "Overview", icon: Activity },
  { id: "search-pages", labelFa: "صفحات موتورهای جستجو", labelEn: "Search engine pages", icon: FileText },
  { id: "crawls", labelFa: "خزش‌های موتور جستجو", labelEn: "Search engine crawls", icon: Globe },
  { id: "visits", labelFa: "بازدیدها", labelEn: "Visits", icon: Search },
  { id: "logs", labelFa: "لاگ‌ها", labelEn: "Logs", icon: Clock3 },
  { id: "settings", labelFa: "تنظیمات", labelEn: "Settings", icon: Settings },
];

const copy: Record<SeoTabId, { fa: string; en: string }> = {
  overview: {
    fa: "نمای کلی سلامت فنی و قابلیت کشف وب‌سایت، بر پایه مشاهدات واقعی و قابل ردیابی.",
    en: "A technical health and discoverability overview grounded in traceable observations.",
  },
  "search-pages": {
    fa: "فهرست صفحات فقط پس از خزش موفق و ذخیره شواهد هر صفحه نمایش داده می‌شود.",
    en: "Pages appear only after a successful crawl has persisted page-level evidence.",
  },
  crawls: {
    fa: "تاریخچه خزش‌ها باید وضعیت اجرا، دامنه پوشش، محدودیت‌ها و منبع دریافت را نشان دهد.",
    en: "Crawl history must show execution status, scope, limitations, and acquisition source.",
  },
  visits: {
    fa: "داده بازدید و عملکرد جست‌وجو به اتصال تأییدشده به منبع تحلیلی نیاز دارد.",
    en: "Search visits and performance require a verified analytics/search-performance connection.",
  },
  logs: {
    fa: "گزارش رخدادها پس از ثبت اجرای واقعی عملیات و خطاهای آن در دسترس خواهد بود.",
    en: "Operation logs become available after real runs and their failures are persisted.",
  },
  settings: {
    fa: "تنظیمات سرویس باید به وب‌سایت ثبت‌شده و مجوزهای همان Workspace محدود بماند.",
    en: "Service settings must remain scoped to the registered Workspace website and its permissions.",
  },
};

export default function SeoServiceDashboard() {
  const { language, direction } = useTheme();
  const isFa = language === "fa";
  const [activeTab, setActiveTab] = useState<SeoTabId>("overview");
  const [isLoading, setIsLoading] = useState(true);
  const [availability, setAvailability] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getTechnicalSeoDashboardAction()
      .then((response) => {
        if (!active) return;
        if (response.success && "result" in response && response.result) {
          const result = response.result as { status?: string; reason?: string };
          setAvailability(result.status === "unavailable" ? result.reason ?? "crawl_required" : null);
          setLoadFailed(false);
        } else {
          setLoadFailed(true);
        }
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const activeTabConfig = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];

  return (
    <div className="space-y-6 text-start" dir={direction}>
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--sky-blue-500)]">
            <Search size={22} />
          </span>
          <div>
            <h1 className="text-2xl font-black text-[var(--text-primary)]">
              {isFa ? "هوشمندی موتورهای جست‌وجو (SEO)" : "Search Engine Optimization (SEO)"}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {isFa
                ? "تحلیل فنی، خزش، ایندکس‌پذیری و عملکرد جست‌وجو بر پایه داده واقعی."
                : "Technical analysis, crawling, indexability, and search performance based on real data."}
            </p>
          </div>
        </div>
      </header>

      <nav
        role="tablist"
        aria-label={isFa ? "بخش‌های SEO" : "SEO sections"}
        className="flex gap-2 overflow-x-auto border-b border-[var(--border)] pb-2"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`seo-tab-${tab.id}`}
              aria-controls={`seo-panel-${tab.id}`}
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sky-blue-500)] ${selected ? "bg-[var(--sky-blue-500)]/10 text-[var(--sky-blue-500)]" : "text-[var(--text-secondary)] hover:bg-[var(--muted-surface)]"}`}
            >
              <Icon size={15} />
              {isFa ? tab.labelFa : tab.labelEn}
            </button>
          );
        })}
      </nav>

      <section
        role="tabpanel"
        id={`seo-panel-${activeTab}`}
        aria-labelledby={`seo-tab-${activeTab}`}
        className="space-y-5"
      >
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-[var(--text-primary)]">
                {isFa ? activeTabConfig.labelFa : activeTabConfig.labelEn}
              </h2>
              <p className="mt-2 max-w-3xl text-xs leading-7 text-[var(--text-secondary)]">
                {isFa ? copy[activeTab].fa : copy[activeTab].en}
              </p>
            </div>
            <span className="rounded-full border border-[var(--border)] px-3 py-1 text-[10px] font-bold text-[var(--text-muted)]">
              {isFa ? "بدون امتیاز ساختگی" : "No synthetic scores"}
            </span>
          </div>

          {activeTab === "overview" && (
            <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--background)]/50 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <ShieldCheck size={17} className="text-[var(--text-muted)]" />
                {isLoading
                  ? (isFa ? "در حال بررسی وضعیت وب‌سایت..." : "Checking website readiness...")
                  : loadFailed
                    ? (isFa ? "وضعیت سرویس قابل دریافت نیست" : "Service status could not be loaded")
                    : availability
                      ? (isFa ? "هنوز تحلیل قابل اتکا در دسترس نیست" : "No verified analysis is available yet")
                      : (isFa ? "وضعیت تحلیل نیازمند بازبینی شواهد است" : "Analysis evidence requires review")}
              </div>
              <p className="mt-2 text-xs leading-6 text-[var(--text-secondary)]">
                {isFa
                  ? "تا زمانی که خزش واقعی در محدوده Workspace انجام و شواهد صفحات ذخیره نشده باشد، هیچ امتیاز سلامت یا تعداد مشکل به‌صورت پیش‌فرض نمایش داده نمی‌شود."
                  : "No health score or issue count is shown by default. A real Workspace-scoped crawl and persisted page observations are required first."}
              </p>
            </div>
          )}

          {activeTab !== "overview" && (
            <div className="mt-5 rounded-xl border border-dashed border-[var(--border)] p-4">
              <p className="text-xs leading-6 text-[var(--text-secondary)]">
                {isFa
                  ? "این بخش تا زمان اتصال منبع داده و ثبت اجرای قابل ردیابی، در وضعیت آماده‌سازی باقی می‌ماند."
                  : "This section remains in preparation until a data source is connected and traceable runs are persisted."}
              </p>
            </div>
          )}

          <Link
            href={`/${language}/dashboard/seo/technical`}
            className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--sky-blue-500)]/60"
          >
            {isFa ? "رفتن به ابزار تحلیل فنی" : "Open technical SEO workspace"}
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </section>
    </div>
  );
}
