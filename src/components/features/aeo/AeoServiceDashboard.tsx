"use client";

import Link from "next/link";
import { useState } from "react";
import { useTheme } from "@/components/ThemeProvider";
import AeoContentIntelligenceDashboard from "@/components/features/aeo/AeoContentIntelligenceDashboard";
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  MapPin,
  MessageSquareText,
  Network,
  RadioTower,
  Sparkles,
} from "lucide-react";

type AeoTabId =
  | "visibility"
  | "sentiment"
  | "mentions"
  | "sources"
  | "fanout"
  | "topics"
  | "location";

const tabs: Array<{
  id: AeoTabId;
  labelFa: string;
  labelEn: string;
  descriptionFa: string;
  descriptionEn: string;
  icon: typeof Activity;
}> = [
  {
    id: "visibility",
    labelFa: "قابلیت مشاهده",
    labelEn: "Visibility",
    descriptionFa: "آمادگی محتوای واقعی برای پاسخ‌گویی به پرسش‌های مشخص.",
    descriptionEn: "Readiness of acquired content to answer explicit questions.",
    icon: RadioTower,
  },
  {
    id: "sentiment",
    labelFa: "احساسات",
    labelEn: "Sentiment",
    descriptionFa: "تحلیل احساسات فقط پس از اتصال نمونه‌های پاسخ و روش ارزیابی معتبر فعال می‌شود.",
    descriptionEn: "Sentiment analysis requires acquired response samples and a validated evaluation method.",
    icon: Activity,
  },
  {
    id: "mentions",
    labelFa: "اشاره‌ها",
    labelEn: "Mentions",
    descriptionFa: "تفکیک اشاره مستقیم، اشاره مبهم و اشاره به موجودیت‌های مشابه.",
    descriptionEn: "Distinguish direct mentions, ambiguous references, and lookalike entities.",
    icon: MessageSquareText,
  },
  {
    id: "sources",
    labelFa: "منابع",
    labelEn: "Sources",
    descriptionFa: "مشاهده منابع و رخدادهای استناد ثبت‌شده برای برند.",
    descriptionEn: "Inspect persisted source records and brand citation occurrences.",
    icon: Network,
  },
  {
    id: "fanout",
    labelFa: "فن‌آوت",
    labelEn: "Fan-out",
    descriptionFa: "بررسی گسترش پرسش‌ها به زیرپرسش‌های مرتبط؛ نیازمند مجموعه پرسش نسخه‌دار.",
    descriptionEn: "Explore query expansion into related sub-questions using versioned question sets.",
    icon: Sparkles,
  },
  {
    id: "topics",
    labelFa: "مباحث",
    labelEn: "Topics",
    descriptionFa: "پوشش موضوعی و شکاف‌های محتوایی در دامنه مشخص.",
    descriptionEn: "Topic coverage and content gaps within an explicit scope.",
    icon: BookOpen,
  },
  {
    id: "location",
    labelFa: "مکان",
    labelEn: "Location",
    descriptionFa: "تحلیل وابسته به مکان تنها با تعیین بازار، زبان و منبع جغرافیایی معتبر نمایش داده می‌شود.",
    descriptionEn: "Location-specific analysis requires an explicit market, locale, and trusted geographic source.",
    icon: MapPin,
  },
];

function EvidencePendingPanel({
  title,
  description,
  isFa,
  href,
  linkLabel,
}: {
  title: string;
  description: string;
  isFa: boolean;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <section className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] p-6 md:p-8">
      <div className="mb-3 flex items-center gap-2 text-[var(--text-muted)]">
        <Activity size={17} />
        <span className="text-[10px] font-bold uppercase tracking-wider">
          {isFa ? "نیازمند شواهد معتبر" : "Verified evidence required"}
        </span>
      </div>
      <h2 className="text-base font-black text-[var(--text-primary)]">{title}</h2>
      <p className="mt-2 max-w-3xl text-xs leading-7 text-[var(--text-secondary)]">{description}</p>
      {href && linkLabel && (
        <Link
          href={href}
          className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--sky-blue-500)]/60"
        >
          {linkLabel}
          <ArrowUpRight size={14} />
        </Link>
      )}
    </section>
  );
}

export default function AeoServiceDashboard() {
  const { language, direction } = useTheme();
  const isFa = language === "fa";
  const [activeTab, setActiveTab] = useState<AeoTabId>("visibility");
  const active = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];

  const routeByTab: Partial<Record<AeoTabId, { href: string; labelFa: string; labelEn: string }>> = {
    sources: {
      href: `/${language}/dashboard/brand/citations`,
      labelFa: "رفتن به منابع و استنادهای برند",
      labelEn: "Open brand sources and citations",
    },
    fanout: {
      href: `/${language}/dashboard/aeo/playground`,
      labelFa: "رفتن به فضای تحقیق پرسش‌ها",
      labelEn: "Open question research workspace",
    },
    topics: {
      href: `/${language}/dashboard/content`,
      labelFa: "رفتن به مدیریت محتوا و موضوعات",
      labelEn: "Open content and topic workspace",
    },
  };

  return (
    <div className="space-y-6 text-start" dir={direction}>
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--sky-blue-500)]">
            <Sparkles size={22} />
          </span>
          <div>
            <h1 className="text-2xl font-black text-[var(--text-primary)]">
              {isFa ? "هوشمندی پاسخ و محتوا (AEO)" : "Answer Engine Optimization (AEO)"}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {isFa
                ? "آمادگی محتوا برای پاسخ‌گویی دقیق، ساختاریافته و قابل استناد به پرسش‌های مخاطب."
                : "Make content clear, structured, and evidence-backed so it can answer audience questions."}
            </p>
          </div>
        </div>
      </header>

      <nav
        aria-label={isFa ? "بخش‌های AEO" : "AEO sections"}
        role="tablist"
        className="flex gap-2 overflow-x-auto border-b border-[var(--border)] pb-2"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`aeo-panel-${tab.id}`}
              id={`aeo-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sky-blue-500)] ${selected ? "bg-[var(--sky-blue-500)]/10 text-[var(--sky-blue-500)]" : "text-[var(--text-secondary)] hover:bg-[var(--muted-surface)]"}`}
            >
              <Icon size={15} />
              {isFa ? tab.labelFa : tab.labelEn}
            </button>
          );
        })}
      </nav>

      <div
        role="tabpanel"
        id={`aeo-panel-${activeTab}`}
        aria-labelledby={`aeo-tab-${activeTab}`}
        className="min-w-0"
      >
        {activeTab === "visibility" ? (
          <AeoContentIntelligenceDashboard />
        ) : (
          <EvidencePendingPanel
            isFa={isFa}
            title={isFa ? active.labelFa : active.labelEn}
            description={isFa ? active.descriptionFa : active.descriptionEn}
            href={routeByTab[activeTab]?.href}
            linkLabel={isFa ? routeByTab[activeTab]?.labelFa ?? "" : routeByTab[activeTab]?.labelEn ?? ""}
          />
        )}
      </div>
    </div>
  );
}
