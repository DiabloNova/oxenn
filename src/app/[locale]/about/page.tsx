"use client";

import React, { use } from "react";
import { LandingHeader } from "@/components/marketing/LandingHeader";
import { LandingFooter } from "@/components/marketing/LandingFooter";
import AppSidebar from "@/components/navigation/AppSidebar";
import { Sparkles, Users, Award, Milestone } from "lucide-react";

export default function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const resolvedParams = use(params);
  const locale = resolvedParams.locale;
  const isFa = locale === "fa";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)] text-[var(--text-primary)]" style={{ direction: isFa ? "rtl" : "ltr" }}>
      <AppSidebar />
      <LandingHeader />

      <main className="flex-1 pt-32 pb-24 relative overflow-hidden">
        {/* Decorative background orbs */}
        <div className="absolute top-1/4 right-1/4 w-[35vw] h-[35vw] bg-gradient-to-br from-[#38bdf8]/15 to-[#f97316]/5 rounded-full blur-[100px] pointer-events-none -z-10" />
        <div className="absolute inset-0 grid-backdrop opacity-[0.25] pointer-events-none -z-10" />

        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-12 relative z-10">
          <div className="text-center space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-xs font-bold text-sky-400">
              <Sparkles size={12} className="animate-pulse" />
              <span>{isFa ? "درباره‌ی ما" : "About Us"}</span>
            </span>
            <h1 className="font-display font-black text-4xl sm:text-5xl text-gradient-brand">
              {isFa ? "هر کسب‌وکار، جهانی از فرصت‌هاست؛ اوژن، شناخت و مدیریت این فرصت‌هاست." : "Understand what you offer. Make clearer improvement decisions."}
            </h1>
            <p className="text-lg text-[var(--text-secondary)] leading-relaxed max-w-2xl mx-auto">
              {isFa
                ? "اوژن پلتفرمی یکپارچه و مبتنی بر هوش مصنوعی است که خدمات بهینه‌سازی برای موتورهای جست‌وجو (SEO)، موتورهای پاسخ‌گو (AEO) و موتورهای مولد (GEO) را در کنار یک عامل هوش مصنوعی داخلی، در اختیار کسب‌وکارها و آژانس‌ها قرار می‌دهد."
                : "oxenn is an integrated, multi-tenant platform powered by AI infrastructure. It helps Iranian businesses understand their target markets and improve brand discoverability through SEO, AEO, and GEO services."}
            </p>
          </div>

          {/* Core values grid */}
          <div className="grid md:grid-cols-2 gap-6 pt-6">
            <div className="glass-panel p-6 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] space-y-3">
              <div className="w-10 h-10 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <Users size={20} />
              </div>
              <h3 className="text-lg font-bold font-display">{isFa ? "ماموریت ما" : "Our Mission"}</h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed font-medium">
                {isFa
                  ? "اوژن با گردآوری ابزارهای موردنیاز کسب‌وکارها در یک داشبورد متمرکز، فرایند شناخت بازار، تحلیل حضور دیجیتال و بهبود دیده‌شدن برند را ساده‌تر و منسجم‌تر می‌کند."
                  : "oxenn brings the tools businesses need into one centralized dashboard, making market understanding, digital presence assessment, and brand discoverability workflows more connected and manageable."}
              </p>
            </div>

            <div className="glass-panel p-6 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] space-y-3">
              <div className="w-10 h-10 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-center justify-center text-orange-400">
                <Award size={20} />
              </div>
              <h3 className="text-lg font-bold font-display">{isFa ? "عامل هوشمند داخلی اوژن" : "oxenn’s Internal AI Agent"}</h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed font-medium">
                {isFa
                  ? "ERA عامل هوشمند داخلی اوژن است که بر پایه معماری SRCS طراحی شده است. این عامل برای هماهنگ‌سازی فرایندهای هوشمند در بستر اوژن توسعه داده می‌شود و جایگزین کنترل‌های دسترسی، قواعد کسب‌وکار یا تأیید انسانی در اقدامات حساس نیست."
                  : "ERA is oxenn’s internal intelligent agent, designed around the SRCS architecture. It coordinates intelligent workflows within the platform and does not replace access controls, business rules, or human approval for sensitive actions."}
              </p>
            </div>
          </div>

          <div className="glass-panel p-8 rounded-3xl border border-[var(--glass-border)] bg-[var(--glass-bg)] space-y-4">
            <h2 className="text-xl font-bold font-display flex items-center gap-2">
              <Milestone className="text-[#38bdf8]" size={22} />
              <span>{isFa ? "معرفی اوژن" : "About oxenn"}</span>
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed font-medium">
              {isFa
                ? "کسب‌وکارها می‌توانند خدمات SEO، AEO و GEO اوژن را متناسب با نیاز خود به‌صورت مستقل یا در قالب مجموعه‌ای هماهنگ به کار بگیرند و یافته‌ها و اولویت‌های بهبود را در یک فضای مشترک دنبال کنند."
                : "Businesses can use oxenn’s SEO, AEO, and GEO services independently or as a coordinated set, then review findings and prioritize improvements within one shared workspace."}
            </p>
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
