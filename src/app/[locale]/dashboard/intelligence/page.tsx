"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useTheme } from "@/components/ThemeProvider";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldCheck } from "lucide-react";
import { getBrandIntelligenceOverviewAction } from "@/app/actions/brand-intelligence";
import type { AIBrandAuthorityMetrics } from "@/features/ai-intelligence/services/brand-intelligence-service";
import type { BrandProfileOption } from "@/features/brand-profile/contracts";

interface IntelligenceResponse {
  success: boolean;
  error?: string;
  result?: {
    status: string;
    message?: string;
    brands?: BrandProfileOption[];
    authorityMetrics?: AIBrandAuthorityMetrics;
    alerts?: Array<{ code: string; message: string }>;
  };
}

function formatMetric(value: number | null | undefined, suffix = "%"): string {
  return value === null || value === undefined ? "—" : `${value}${suffix}`;
}

export default function IntelligencePage() {
  const { language } = useTheme();
  const isRtl = language === "fa";
  const [loading, setLoading] = useState(true);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [brands, setBrands] = useState<BrandProfileOption[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [metrics, setMetrics] = useState<AIBrandAuthorityMetrics | null>(null);
  const [alerts, setAlerts] = useState<Array<{ code: string; message: string }>>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setMetrics(null);
      setAlerts([]);

      try {
        const response = await getBrandIntelligenceOverviewAction(selectedBrandId || undefined) as IntelligenceResponse;
        if (!active) return;

        if (response.success && response.result) {
          setBrands(response.result.brands || []);
          setStatus(response.result.status);
          setStatusMessage(response.result.message || "");
          if (response.result.status === "ready" && response.result.authorityMetrics) {
            setMetrics(response.result.authorityMetrics);
            setAlerts(response.result.alerts || []);
          }
        } else {
          setStatus(null);
          setError(response.error || (isRtl
            ? "بارگذاری داده‌های تحلیل برند با مشکل روبه‌رو شد."
            : "Brand Intelligence data could not be loaded."));
        }
      } catch {
        if (!active) return;
        setStatus(null);
        setError(isRtl
          ? "بارگذاری داده‌های تحلیل برند با مشکل روبه‌رو شد."
          : "Brand Intelligence data could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [isRtl, selectedBrandId, reloadVersion]);

  const metricRows = [
    { key: "mentionCoverage", label: isRtl ? "پوشش اشاره به برند" : "Brand mention coverage", value: metrics?.mentionCoverage },
    { key: "modelCoverage", label: isRtl ? "پوشش مدل‌ها" : "Model coverage", value: metrics?.modelCoverage },
    { key: "recommendationPresenceScore", label: isRtl ? "حضور در پیشنهادها" : "Recommendation presence", value: metrics?.recommendationPresenceScore },
    { key: "positiveContextRatio", label: isRtl ? "نسبت زمینه مثبت" : "Positive context ratio", value: metrics?.positiveContextRatio },
    { key: "citationSupportScore", label: isRtl ? "پشتیبانی استنادی" : "Citation support", value: metrics?.citationSupportScore },
    { key: "associationStrength", label: isRtl ? "قدرت ارتباط معنایی" : "Semantic association strength", value: metrics?.associationStrength },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {isRtl ? "تحلیل برند و مفاهیم مرتبط" : "Brand Intelligence Analyzer"}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {isRtl
              ? "این صفحه فقط شاخص‌هایی را نمایش می‌دهد که از شواهد ثبت‌شده و قابل انتساب به برند محاسبه شده‌اند."
              : "Only metrics backed by recorded evidence attributable to the selected Brand are displayed."}
          </p>
        </div>
        <Button variant="outline" onClick={() => setReloadVersion((value) => value + 1)} disabled={loading} className="flex items-center gap-2">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          <span>{isRtl ? "وضعیت داده‌ها" : "Evidence status"}</span>
        </Button>
      </div>

      {brands.length > 1 && (
        <div className="max-w-lg space-y-2">
          <label htmlFor="brand-intelligence-brand" className="text-xs font-bold text-[var(--text-secondary)]">
            {isRtl ? "برند مورد تحلیل" : "Brand to analyze"}
          </label>
          <select
            id="brand-intelligence-brand"
            value={selectedBrandId}
            onChange={(event) => setSelectedBrandId(event.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm text-[var(--text-primary)]"
            disabled={loading}
          >
            <option value="">{isRtl ? "انتخاب برند" : "Select a Brand"}</option>
            {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
          </select>
        </div>
      )}

      {error && (
        <Card className="border border-red-500/30 bg-[var(--card)]">
          <CardContent className="p-4 flex items-start gap-3 text-sm text-red-500">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <Card>
          <CardContent className="p-10 flex items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
            <RefreshCw size={18} className="animate-spin" />
            {isRtl ? "در حال بررسی شواهد برند..." : "Checking Brand evidence..."}
          </CardContent>
        </Card>
      ) : status && status !== "ready" ? (
        <Card className="border border-[var(--border)] bg-[var(--card)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-amber-500" />
              {isRtl ? "تحلیل هنوز آماده نیست" : "Analysis is not ready yet"}
            </CardTitle>
            <CardDescription>{statusMessage}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link href={`/${language}/dashboard/brand`} className="text-sm font-semibold text-[var(--sky-blue-500)] hover:underline">
              {isRtl ? "تکمیل و تأیید هویت برند" : "Complete and review Brand identity"}
            </Link>
            {brands.length > 1 && (
              <span className="text-xs text-[var(--text-muted)]">
                {isRtl ? "برای هر تحلیل، یک برند را صریحاً انتخاب کنید." : "Select one Brand explicitly for each analysis."}
              </span>
            )}
          </CardContent>
        </Card>
      ) : metrics ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="flex flex-col justify-between">
              <CardHeader>
                <CardTitle>{isRtl ? "اعتبار برند بر اساس شواهد" : "Evidence-backed Brand authority"}</CardTitle>
                <CardDescription>
                  {isRtl ? "امتیاز کلی فقط در صورت وجود مؤلفه‌های قابل اندازه‌گیری محاسبه می‌شود." : "The aggregate is calculated only when measurable evidence is available."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center justify-center py-8">
                <div className="w-36 h-36 rounded-full border-4 border-[var(--border)] flex flex-col items-center justify-center">
                  <span className="text-4xl font-black text-[var(--text-primary)]">
                    {formatMetric(metrics.overallAuthorityScore, "")}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] mt-1">/ 100</span>
                </div>
                <Badge variant={metrics.measurementStatus === "measured" ? "success" : "neutral"} className="mt-5">
                  {metrics.measurementStatus === "measured"
                    ? (isRtl ? "دارای اندازه‌گیری" : "Measured")
                    : (isRtl ? "شواهد ناکافی" : "Insufficient evidence")}
                </Badge>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>{isRtl ? "شاخص‌ها و وضعیت اندازه‌گیری" : "Metrics and measurement status"}</CardTitle>
                <CardDescription>
                  {isRtl ? "خط تیره به معنی نبود شواهد کافی است، نه امتیاز صفر." : "A dash means evidence is unavailable, not that the score is zero."}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {metricRows.map((metric) => (
                  <div key={metric.key} className="rounded-lg border border-[var(--border)] p-3">
                    <div className="text-xs text-[var(--text-secondary)]">{metric.label}</div>
                    <div className="mt-1 text-xl font-bold text-[var(--text-primary)]">{formatMetric(metric.value)}</div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{isRtl ? "حجم شواهد ثبت‌شده" : "Recorded evidence volume"}</CardTitle>
              <CardDescription>{isRtl ? "تعداد مشاهدات موجود در منبع دادهٔ هر شاخص" : "Observation counts available to the measurement pipeline"}</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-lg bg-[var(--background)] p-4">
                <div className="text-xs text-[var(--text-secondary)]">{isRtl ? "مشاهدات پیشنهاد مدل" : "Recommendation observations"}</div>
                <div className="text-2xl font-black text-[var(--text-primary)]">{metrics.evidenceCounts.recommendationObservations}</div>
              </div>
              <div className="rounded-lg bg-[var(--background)] p-4">
                <div className="text-xs text-[var(--text-secondary)]">{isRtl ? "منابع ارجاع‌دهنده به وب‌سایت" : "Owned-domain citation sources"}</div>
                <div className="text-2xl font-black text-[var(--text-primary)]">{metrics.evidenceCounts.ownedCitationSources}</div>
              </div>
              <div className="rounded-lg bg-[var(--background)] p-4">
                <div className="text-xs text-[var(--text-secondary)]">{isRtl ? "ارتباط‌های مرتبط با برند" : "Brand associations"}</div>
                <div className="text-2xl font-black text-[var(--text-primary)]">{metrics.evidenceCounts.brandAssociations}</div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{isRtl ? "هشدارهای مبتنی بر شواهد" : "Evidence-based alerts"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {alerts.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                  <CheckCircle2 size={16} />
                  {metrics.overallAuthorityScore === null
                    ? (isRtl ? "برای ارزیابی وضعیت برند هنوز شواهد کافی وجود ندارد." : "There is not enough evidence to assess Brand status.")
                    : (isRtl ? "در شواهد ثبت‌شده هشدار فعالی شناسایی نشد." : "No active alerts were found in recorded evidence.")}
                </div>
              ) : alerts.map((alert) => (
                <div key={alert.code} className="rounded-lg border border-[var(--border)] p-3">
                  <div className="font-semibold text-sm text-[var(--text-primary)]">{alert.code}</div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">{alert.message}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      ) : null}

      <div className="flex flex-wrap gap-4 text-sm">
        <Link href={`/${language}/dashboard/brand`} className="font-semibold text-[var(--sky-blue-500)] hover:underline">
          {isRtl ? "مشاهده پروفایل برند" : "View Brand profile"}
        </Link>
        <Link href={`/${language}/dashboard/brand-monitoring`} className="font-semibold text-[var(--sky-blue-500)] hover:underline">
          {isRtl ? "مشاهده جزئیات پایش برند" : "Open Brand monitoring"}
        </Link>
      </div>
    </div>
  );
}
