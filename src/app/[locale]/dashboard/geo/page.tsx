"use client";

import Link from "next/link";
import { useTheme } from "@/components/ThemeProvider";
import GeoVisibilityAuditDashboard from "@/components/features/geo/GeoVisibilityAuditDashboard";
import {
  BookOpen,
  BrainCircuit,
  FileText,
  Map,
  Network,
  Wrench,
  ArrowUpRight,
} from "lucide-react";

export default function GeoPage() {
  const { language, direction } = useTheme();
  const isFa = language === "fa";

  const sections = [
    {
      id: "answer-content",
      href: `/${language}/dashboard/aeo/content`,
      icon: BookOpen,
      title: isFa ? "محتوای پاسخ‌محور" : "Answer-ready content",
      description: isFa
        ? "ارزیابی آمادگی محتوای واقعی برای پاسخ به پرسش‌ها؛ فقط پس از دریافت شواهد معتبر."
        : "Assess whether acquired page content answers explicit questions; requires verified content evidence.",
      status: isFa ? "خدمت مستقل AEO" : "Independent AEO service",
    },
    {
      id: "brand-citation",
      href: `/${language}/dashboard/brand/citations`,
      icon: Network,
      title: isFa ? "ساختار استناد برند" : "Brand citation structure",
      description: isFa
        ? "بررسی منابع، دامنه‌های ارجاع‌دهنده و شواهد استناد برند."
        : "Inspect sources, referring domains, and persisted brand citation evidence.",
      status: isFa ? "منابع ثبت‌شده" : "Persisted sources",
    },
    {
      id: "technical-issues",
      href: `/${language}/dashboard/technical-issues`,
      icon: Wrench,
      title: isFa ? "مشکلات فنی" : "Technical issues",
      description: isFa
        ? "پیگیری مشکلات فنی کشف‌شده در محدوده خزش و وب‌سایت."
        : "Review technical issues discovered within the website acquisition scope.",
      status: isFa ? "وابسته به خزش واقعی" : "Requires a real crawl",
    },
    {
      id: "sitemap",
      href: `/${language}/dashboard/seo/technical`,
      icon: Map,
      title: isFa ? "سایت‌مپ و قابلیت خزش" : "Sitemap & crawlability",
      description: isFa
        ? "بررسی سایت‌مپ، robots و دسترسی موتورهای جست‌وجو از مسیر تحلیل فنی."
        : "Inspect sitemap, robots directives, and crawler accessibility through technical SEO.",
      status: isFa ? "در خدمت SEO" : "Part of SEO",
    },
    {
      id: "model-understanding",
      href: "#geo-observations",
      icon: BrainCircuit,
      title: isFa ? "درک برند توسط مدل‌های زبانی" : "Brand representation in AI",
      description: isFa
        ? "اندازه‌گیری اشاره، جایگاه و استناد در نمونه‌های واقعی پاسخ مدل‌های پشتیبانی‌شده."
        : "Measure brand mentions, inclusion, and citations in observed responses from supported models.",
      status: isFa ? "Gemini در این نسخه" : "Gemini in this release",
    },
  ];

  return (
    <div className="space-y-7 text-start" dir={direction}>
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--sky-blue-500)]">
            <BrainCircuit size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-black text-[var(--text-primary)]">
              {isFa ? "هوشمندی حضور برند در موتورهای مولد (GEO)" : "Generative Engine Optimization (GEO)"}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {isFa
                ? "سنجش شواهد قابل مشاهده از حضور و بازنمایی برند در پاسخ‌های هوش مصنوعی؛ بدون ادعای دسترسی به منطق داخلی مدل‌ها."
                : "Measure observable brand representation in AI-generated answers without claiming access to hidden model reasoning."}
            </p>
          </div>
        </div>
      </header>

      <section aria-label={isFa ? "حوزه‌های GEO" : "GEO capabilities"} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Link
              key={section.id}
              href={section.href}
              className="group rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 transition-colors hover:border-[var(--sky-blue-500)]/60 hover:bg-[var(--muted-surface)]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sky-blue-500)]"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--sky-blue-500)]/10 text-[var(--sky-blue-500)]">
                  <Icon size={18} />
                </span>
                <ArrowUpRight size={15} className="text-[var(--text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">{section.title}</h2>
              <p className="mt-2 min-h-[4.5rem] text-xs leading-6 text-[var(--text-secondary)]">{section.description}</p>
              <p className="mt-3 border-t border-[var(--border)] pt-3 text-[10px] font-semibold text-[var(--text-muted)]">{section.status}</p>
            </Link>
          );
        })}
      </section>

      <section id="geo-observations" aria-label={isFa ? "پایش مشاهده‌های GEO" : "GEO observations"}>
        <GeoVisibilityAuditDashboard />
      </section>
    </div>
  );
}
