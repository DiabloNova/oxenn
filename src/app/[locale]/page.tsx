import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isSupportedLocale } from "@/config/i18n";
import { LandingHeader } from "@/components/marketing/LandingHeader";
import { LandingSections } from "@/components/marketing/LandingSections";
import { LandingFooter } from "@/components/marketing/LandingFooter";

type PageProps = { params: Promise<{ locale: string }> };

const pageMetadata = {
  fa: {
    title: "اوژن | پلتفرم یکپارچه بهینه‌سازی موتورهای جست‌وجو (SEO)، موتورهای پاسخ‌گو (AEO) و موتورهای مولد (GEO)",
    description:
      "اوژن پلتفرمی یکپارچه و چندمستأجره با زیرساخت هوش مصنوعی است که به کسب‌وکارهای ایرانی کمک می‌کند بازار هدف را بهتر بشناسند و دیده‌شدن برند خود را از طریق بهینه‌سازی موتورهای جست‌وجو (SEO)، بهینه‌سازی موتورهای پاسخ‌گو (AEO) و بهینه‌سازی موتورهای مولد (GEO) بهبود دهند.",
  },
  en: {
    title: "oxenn | Integrated AI-Powered SEO, AEO & GEO Platform",
    description:
      "oxenn is an integrated, multi-tenant platform powered by AI infrastructure, helping Iranian businesses understand target markets and improve brand discoverability through SEO, AEO, and GEO services.",
  },
} as const;

export function generateStaticParams() {
  return [{ locale: "fa" }, { locale: "en" }];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return {};
  const copy = pageMetadata[locale];
  return {
    title: copy.title,
    description: copy.description,
    applicationName: "oxenn",
    alternates: { canonical: `/${locale}`, languages: { fa: "/fa", en: "/en" } },
    openGraph: { title: copy.title, description: copy.description, siteName: "oxenn", type: "website" },
    twitter: { card: "summary", title: copy.title, description: copy.description },
  };
}

export default async function MarketingLandingPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  return (
    <div className="signal-atlas" dir={locale === "fa" ? "rtl" : "ltr"} lang={locale}>
      <LandingHeader />
      <LandingSections locale={locale} />
      <LandingFooter />
    </div>
  );
}
