import { redirect } from "next/navigation";
import { UserRound } from "lucide-react";
import { getSession } from "@/services/auth/session";
import { DeactivateAccountForm } from "@/components/DeactivateAccountForm";
import { getConfirmedBrandReadinessAction } from "@/app/actions/brand-readiness";
import { BUSINESS_SECTORS } from "@/config/business-sectors";

export default async function DashboardProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const isFa = locale === "fa";
  const session = await getSession();
  if (session?.status !== "authenticated" || !session.user) redirect(`/${locale}/login`);
  const user = session.user;
  const brandReadiness = await getConfirmedBrandReadinessAction();
  const workspaceId = user.workspaceId?.trim();
  const hasWorkspaceRole = Boolean(workspaceId && workspaceId !== "ws-default" && user.role);
  const roleLabel = hasWorkspaceRole
    ? (isFa
      ? ({ workspace_admin: "مدیر فضای کاری", super_admin: "مدیر ارشد سامانه", viewer: "مشاهده‌گر" } as const)[user.role as "workspace_admin" | "super_admin" | "viewer"] ?? "نامشخص"
      : ({ workspace_admin: "Workspace administrator", super_admin: "System administrator", viewer: "Viewer" } as const)[user.role as "workspace_admin" | "super_admin" | "viewer"] ?? "Unknown")
    : (isFa ? "مالک حساب" : "Account owner");
  const rows = [
    [isFa ? "نام و نام خانوادگی" : "Full name", user.name],
    [isFa ? "نام کاربری" : "Username", user.username || (isFa ? "ثبت نشده" : "Not set")],
    [isFa ? "ایمیل" : "Email address", user.email],
    [isFa ? "نقش حساب" : "Account role", roleLabel],
    [isFa ? "شناسه فضای کاری" : "Workspace ID", hasWorkspaceRole ? user.workspaceId || "" : (isFa ? "هنوز ایجاد نشده" : "Not created yet")],
  ];
  return (
    <section className="mx-auto max-w-3xl space-y-6 p-4 md:p-6" dir={isFa ? "rtl" : "ltr"}>
      <header className="flex items-center gap-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted-surface)] p-3"><UserRound size={24} /></div>
        <div><h1 className="text-2xl font-black text-[var(--text-primary)]">{isFa ? "حساب کاربری" : "My Account"}</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">{isFa ? "اطلاعات حساب ثبت‌شده شما" : "Your registered account information"}</p></div>
      </header>
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]">
        {rows.map(([label, value]) => <div key={label} className="grid gap-2 border-b border-[var(--border)] p-4 last:border-b-0 sm:grid-cols-[minmax(140px,0.7fr)_1.3fr]"><div className="text-sm font-semibold text-[var(--text-secondary)]">{label}</div><div className="break-all text-sm text-[var(--text-primary)]">{value}</div></div>)}
      </div>
      <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
        <header className="space-y-1">
          <h2 className="text-lg font-black text-[var(--text-primary)]">{isFa ? "اطلاعات ذخیره‌شده برند" : "Saved brand information"}</h2>
          <p className="text-sm leading-6 text-[var(--text-secondary)]">{isFa ? "فقط اطلاعاتی که در صفحه بازبینی آمادگی برند تأیید کرده‌اید در این بخش نمایش داده می‌شود. پیش‌نویس‌های موقت در جریان آمادگی برند باقی می‌مانند." : "Only details explicitly confirmed on the brand-readiness review page appear here. Temporary drafts remain inside the onboarding flow."}</p>
        </header>
        {brandReadiness ? (
          <div className="space-y-3">
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div><p className="text-xs text-[var(--text-muted)]">{isFa ? "نوع فعالیت" : "Organization type"}</p><p className="mt-1 font-semibold text-[var(--text-primary)]">{isFa ? "برند" : "Brand"}</p></div>
              <div><p className="text-xs text-[var(--text-muted)]">{isFa ? "نام برند" : "Brand name"}</p><p className="mt-1 font-semibold text-[var(--text-primary)]">{brandReadiness.data.brandName}</p></div>
              <div><p className="text-xs text-[var(--text-muted)]">{isFa ? "وب‌سایت" : "Website"}</p><p className="mt-1 break-all font-semibold text-[var(--text-primary)]">{brandReadiness.data.websiteUrl}</p></div>
              <div><p className="text-xs text-[var(--text-muted)]">{isFa ? "حوزه فعالیت" : "Business sector"}</p><p className="mt-1 font-semibold text-[var(--text-primary)]">{BUSINESS_SECTORS.find((sector) => sector.value === brandReadiness.data.businessSector)?.[isFa ? "fa" : "en"] ?? brandReadiness.data.businessSector}</p></div>
              <div><p className="text-xs text-[var(--text-muted)]">{isFa ? "محدوده بازار" : "Market scope"}</p><p className="mt-1 font-semibold text-[var(--text-primary)]">{({ local: isFa ? "محلی" : "Local", regional: isFa ? "منطقه‌ای" : "Regional", countrywide: isFa ? "کشوری" : "Countrywide", primary_plus_international: isFa ? "بازار اصلی و بین‌المللی" : "Primary + international", global: isFa ? "جهانی" : "Global" } as Record<string, string>)[brandReadiness.data.marketScope]}</p></div>
              <div><p className="text-xs text-[var(--text-muted)]">{isFa ? "کشور" : "Country"}</p><p className="mt-1 font-semibold text-[var(--text-primary)]">{brandReadiness.data.country}</p></div>
              {(brandReadiness.data.marketCity || brandReadiness.data.marketRegion) && <div><p className="text-xs text-[var(--text-muted)]">{isFa ? "شهر و منطقه" : "City and region"}</p><p className="mt-1 font-semibold text-[var(--text-primary)]">{[brandReadiness.data.marketCity, brandReadiness.data.marketRegion].filter(Boolean).join("، ")}</p></div>}
              <div><p className="text-xs text-[var(--text-muted)]">{isFa ? "زبان اصلی" : "Primary language"}</p><p className="mt-1 font-semibold text-[var(--text-primary)]">{({ fa: isFa ? "فارسی" : "Persian", en: isFa ? "انگلیسی" : "English", ar: isFa ? "عربی" : "Arabic", de: isFa ? "آلمانی" : "German", fr: isFa ? "فرانسوی" : "French", es: isFa ? "اسپانیایی" : "Spanish", tr: isFa ? "ترکی" : "Turkish", other: isFa ? "سایر" : "Other" } as Record<string, string>)[brandReadiness.data.primaryLanguage]}</p></div>
              <div className="sm:col-span-2"><p className="text-xs text-[var(--text-muted)]">{isFa ? "نام‌های جایگزین" : "Aliases"}</p><p className="mt-1 font-semibold text-[var(--text-primary)]">{brandReadiness.data.aliases.join("، ") || "—"}</p></div>
            </div>
            <div><p className="text-xs text-[var(--text-muted)]">{isFa ? "رقبای تأییدشده" : "Confirmed competitors"}</p><ul className="mt-2 flex flex-wrap gap-2">{brandReadiness.data.competitors.map((competitor) => <li key={competitor.domain ?? competitor.name} className="rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--text-primary)]">{competitor.name}{competitor.domain ? ` · ${competitor.domain}` : ""}</li>)}</ul></div>
            <p className="text-xs text-[var(--text-muted)]">{isFa ? `نسخه ${brandReadiness.version} · تأیید در ${new Date(brandReadiness.confirmedAt).toLocaleString("fa-IR")}` : `Version ${brandReadiness.version} · Confirmed ${new Date(brandReadiness.confirmedAt).toLocaleString("en-US")}`}</p>
            <a href={`/${locale}/dashboard/brand/onboarding`} className="inline-flex rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold text-[var(--text-secondary)] hover:border-[var(--sky-blue-500)]">{isFa ? "بازبینی یا اصلاح اطلاعات برند" : "Review or edit brand information"}</a>
          </div>
        ) : (
          <p className="rounded-xl bg-[var(--muted-surface)] p-4 text-sm text-[var(--text-muted)]">{isFa ? "هنوز اطلاعات آمادگی برند را تأیید نکرده‌اید. پیش‌نویس موقت شما فقط در فرایند آمادگی برند نمایش داده می‌شود." : "You have not confirmed brand readiness yet. Your temporary draft is visible only inside the brand-readiness flow."}</p>
        )}
      </section>
            <DeactivateAccountForm locale={locale} />
    </section>
  );
}
