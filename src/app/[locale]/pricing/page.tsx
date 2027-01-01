"use client";

import React, { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/Card";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Dialog } from "@/components/Dialog";
import { Check, Sparkles, ChevronRight } from "lucide-react";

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

  // Authentication gate states for non-registered users in the pricing conversion flow
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const handlePlanSelection = React.useCallback((planName: string) => {
    // Do not make an auth/workspace decision until the session has resolved.
    if (session.status === "loading") return;
    setSelectedPlan(planName);

    if (session.status !== "authenticated") {
      // User must register first
      setIsAuthOpen(true);
    } else {
      // Authenticated users go straight to workspace creation
      setIsWorkspaceOpen(true);
    }
  }, [session.status]);

  // Check if there was a pre-selected plan in the query params (e.g. from landing page)
  useEffect(() => {
    const planParam = searchParams?.get("plan");
    if (planParam && session.status !== "loading") {
      queueMicrotask(() => {
        handlePlanSelection(planParam);
      });
    }
  }, [searchParams, handlePlanSelection, session.status]);

  const handleWorkspaceCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceName.trim() || !targetDomain.trim()) return;

    setIsCreatingWorkspace(true);

    // Simulate workspace provision and dispatch pricing viewed/subscription started events
    setTimeout(() => {
      setIsCreatingWorkspace(false);
      setIsWorkspaceOpen(false);

      // Track analytics conversion event if defined
      if (typeof window !== "undefined" && (window as unknown as { dataLayer?: Array<Record<string, unknown>> }).dataLayer) {
        (window as unknown as { dataLayer: Array<Record<string, unknown>> }).dataLayer.push({
          event: "subscription_started",
          plan: selectedPlan,
          domain: targetDomain
        });
      }

      // Route the user directly to the new workspace dashboard
      router.push(`/${language}/dashboard?workspace=${encodeURIComponent(workspaceName)}`);
    }, 1500);
  };

  const strings = {
    title: isRtl ? "طرح‌های اشتراک و تعرفه‌ها" : "Enterprise Grade Pricing",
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

    currency: isRtl ? "تومان / ماه" : "$ / mo",
    ctaFree: isRtl ? "شروع رایگان" : "Start Free Trial",
    ctaPro: isRtl ? "ارتقا به حرفه‌ای" : "Upgrade to Pro",
    ctaEnt: isRtl ? "ارتباط با پشتیبانی" : "Contact Sales",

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
      {/* Ambient background spheres */}
      <div className="ambient-bg fixed inset-0 -z-10">
        <div className="ambient-orb orb-1" />
        <div className="ambient-orb orb-2" />
      </div>

      <div className="max-w-5xl mx-auto space-y-12 animate-fade-in text-center">
        {/* Header Title */}
        <div className="space-y-4 max-w-2xl mx-auto">
          <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest text-[var(--sky-blue-500)] border border-[var(--sky-blue-500)]/20 bg-[var(--sky-blue-500)]/5 inline-block">
            {isRtl ? "تعرفه‌ها" : "PRICING PLANS"}
          </span>
          <h1 className="text-4xl sm:text-5xl font-black text-gradient-brand leading-none font-display">
            {strings.title}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            {strings.subtitle}
          </p>
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">

          {/* FREE PLAN */}
          <Card className="border border-[var(--border)] bg-[var(--card)] backdrop-blur-md hover:border-sky-500/20 transition-all duration-300 flex flex-col justify-between text-start">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-black text-[var(--text-primary)]">{strings.freeTitle}</CardTitle>
              <CardDescription className="text-xs">{strings.freeDesc}</CardDescription>
              <div className="pt-4 flex items-baseline gap-1">
                <span className="text-4xl font-black text-[var(--text-primary)] font-display">{strings.freePrice}</span>
                <span className="text-xs text-[var(--text-muted)] font-bold">{strings.currency}</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-6 pt-0 flex-1 flex flex-col justify-between">
              <ul className="space-y-2.5 text-xs text-[var(--text-secondary)] font-semibold border-t border-[var(--border)] pt-4">
                {strings.freeFeatures.map((feat, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <Check size={14} className="text-emerald-400 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <Button
                variant="outline"
                onClick={() => handlePlanSelection("Free")}
                disabled={session.status === "loading"}
                className="w-full mt-6 py-3 rounded-xl text-xs font-black gap-2 flex items-center justify-center cursor-pointer hover:bg-white/5"
              >
                <span>{strings.ctaFree}</span>
                <ChevronRight size={13} className={isRtl ? "rotate-180" : ""} />
              </Button>
            </CardContent>
          </Card>

          {/* PROFESSIONAL PLAN (Popular Gradient Border) */}
          <div className="relative rounded-3xl p-[2px] bg-gradient-to-br from-[var(--sky-blue-500)] to-[var(--orange-500)] shadow-xl transform md:-translate-y-2">
            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 bg-gradient-to-r from-[var(--sky-blue-500)] to-[var(--orange-500)] text-white text-[9px] font-black rounded-full uppercase tracking-widest shadow-md">
              {isRtl ? "محبوب‌ترین پلن" : "MOST POPULAR"}
            </span>
            <Card className="h-full border-none bg-slate-950/95 backdrop-blur-md rounded-[22px] flex flex-col justify-between text-start">
              <CardHeader className="pb-4">
                <CardTitle className="text-lg font-black text-white">{strings.proTitle}</CardTitle>
                <CardDescription className="text-xs text-slate-300">{strings.proDesc}</CardDescription>
                <div className="pt-4 flex items-baseline gap-1">
                  <span className="text-4xl font-black text-white font-display">{strings.proPrice}</span>
                  <span className="text-xs text-slate-400 font-bold">{strings.currency}</span>
                </div>
              </CardHeader>
              <CardContent className="space-y-6 pt-0 flex-1 flex flex-col justify-between">
                <ul className="space-y-2.5 text-xs text-slate-200 font-semibold border-t border-white/10 pt-4">
                  {strings.proFeatures.map((feat, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <Check size={14} className="text-[var(--sky-blue-500)] shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  variant="primary"
                  onClick={() => handlePlanSelection("Professional")}
                  disabled={session.status === "loading"}
                  className="w-full mt-6 py-3.5 rounded-xl text-xs font-black gap-2 flex items-center justify-center cursor-pointer bg-gradient-to-r from-[var(--sky-blue-500)] to-[var(--orange-500)] border-none text-white shadow-lg"
                >
                  <Sparkles size={14} className="animate-pulse" />
                  <span>{strings.ctaPro}</span>
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* ENTERPRISE PLAN */}
          <Card className="border border-[var(--border)] bg-[var(--card)] backdrop-blur-md hover:border-orange-500/20 transition-all duration-300 flex flex-col justify-between text-start">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-black text-[var(--text-primary)]">{strings.entTitle}</CardTitle>
              <CardDescription className="text-xs">{strings.entDesc}</CardDescription>
              <div className="pt-4 flex items-baseline gap-1">
                <span className="text-4xl font-black text-[var(--text-primary)] font-display">{strings.entPrice}</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-6 pt-0 flex-1 flex flex-col justify-between">
              <ul className="space-y-2.5 text-xs text-[var(--text-secondary)] font-semibold border-t border-[var(--border)] pt-4">
                {strings.entFeatures.map((feat, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <Check size={14} className="text-orange-400 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <Button
                variant="outline"
                onClick={() => handlePlanSelection("Enterprise")}
                disabled={session.status === "loading"}
                className="w-full mt-6 py-3 rounded-xl text-xs font-black gap-2 flex items-center justify-center cursor-pointer hover:bg-white/5"
              >
                <span>{strings.ctaEnt}</span>
                <ChevronRight size={13} className={isRtl ? "rotate-180" : ""} />
              </Button>
            </CardContent>
          </Card>

        </div>
      </div>

      {/* 1. AUTHENTICATION GATE MODAL */}
      <Dialog isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} title={strings.registerTitle}>
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {isRtl
              ? "برای ادامه، ثبت‌نام را در فرم رسمی انجام دهید. پس از تأیید ایمیل، به همین صفحه و پلن انتخاب‌شده بازمی‌گردید تا ادامه دهید."
              : "Complete registration on the secure registration page. After email verification, you will return here with your selected plan so you can continue."}
          </p>
          <div className="flex items-center justify-end gap-3 border-t border-[var(--border)] pt-4">
            <Button variant="outline" type="button" onClick={() => setIsAuthOpen(false)}>
              {isRtl ? "انصراف" : "Cancel"}
            </Button>
            <Button
              variant="primary"
              type="button"
              onClick={() => {
                setIsAuthOpen(false);
                const returnTo = `/${language}/pricing?plan=${encodeURIComponent(selectedPlan ?? "Free")}`;
                router.push(`/${language}/register?returnTo=${encodeURIComponent(returnTo)}`);
              }}
            >
              {strings.registerBtn}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* 2. WORKSPACE CREATION MODAL */}
      <Dialog isOpen={isWorkspaceOpen} onClose={() => setIsWorkspaceOpen(false)} title={strings.workspaceTitle}>
        <form onSubmit={handleWorkspaceCreate} className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {strings.workspaceDesc}
          </p>

          <Input
            label={strings.workspaceNameLabel}
            placeholder={isRtl ? "مثال: هلدینگ دیجی‌کالا" : "e.g., Digikala Group Workspace"}
            value={workspaceName}
            onChange={(e) => setWorkspaceName(e.target.value)}
            disabled={isCreatingWorkspace}
            required
          />

          <Input
            label={strings.targetDomainLabel}
            placeholder="e.g. company.com"
            value={targetDomain}
            onChange={(e) => setTargetDomain(e.target.value)}
            disabled={isCreatingWorkspace}
            required
          />

          <div className="flex items-center gap-3 justify-end pt-4 border-t border-[var(--border)]">
            <Button variant="outline" type="button" onClick={() => setIsWorkspaceOpen(false)} disabled={isCreatingWorkspace}>
              {isRtl ? "انصراف" : "Cancel"}
            </Button>
            <Button variant="primary" type="submit" disabled={isCreatingWorkspace || !workspaceName.trim() || !targetDomain.trim()}>
              {isCreatingWorkspace ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin mr-1.5" />
                  <span>{isRtl ? "در حال راه‌اندازی فضا..." : "Provisioning Workspace..."}</span>
                </>
              ) : (
                <span>{strings.workspaceBtn}</span>
              )}
            </Button>
          </div>
        </form>
      </Dialog>

    </div>
  );
}
