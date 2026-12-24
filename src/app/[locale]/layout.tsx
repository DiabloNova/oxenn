import React from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { RouteAwareAuthProvider } from "@/components/auth/RouteAwareAuthProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { persianPrimary } from "@/config/fonts";
import { siteConfig } from "@/config/site";
import { isSupportedLocale } from "@/config/i18n";
import FloatingSidebar from "@/components/navigation/FloatingSidebar";
import GlobalNavigationControls from "@/components/navigation/GlobalNavigationControls";
import "../globals.css";

export async function generateMetadata({ params }: LayoutProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return {};

  const isFa = locale === "fa";
  const title = isFa
    ? "اوژن | پلتفرم یکپارچه هوشمند برای کسب‌وکارها"
    : "OXENN | Integrated AI-Powered Business Platform";
  const description = isFa
    ? "پلتفرم یکپارچه و چندمستأجره اوژن با زیرساخت هوش مصنوعی، ابزارهای SEO، AEO و GEO را برای کمک به کسب‌وکارهای ایرانی در شناخت بازار هدف و بهبود دیده‌شدن برند فراهم می‌کند."
    : "OXENN brings AI-powered SEO, AEO, and GEO services into one multi-tenant platform, helping Iranian businesses understand target markets and improve brand discoverability.";

  return {
    metadataBase: new URL(siteConfig.url),
    title: { default: title, template: "%s | OXENN" },
    description,
    applicationName: "OXENN",
    icons: { icon: [{ url: "/oxenn-mark.svg", type: "image/svg+xml" }], shortcut: "/oxenn-mark.svg", apple: "/oxenn-mark.svg" },
    openGraph: { title, description, siteName: "OXENN", type: "website", images: [{ url: "/oxenn-mark.svg", alt: "OXENN brand mark" }] },
    twitter: { card: "summary", title, description, images: ["/oxenn-mark.svg"] },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#102024" },
  ],
  colorScheme: "light dark",
};

interface LayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function RootLayout({ children, params }: LayoutProps) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  const fontClasses = persianPrimary.variable;

  return (
    <html lang={locale} dir={locale === "fa" ? "rtl" : "ltr"} className={fontClasses} style={{ backgroundColor: "var(--background)" }}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name: "OXENN", url: siteConfig.url, logo: { "@type": "ImageObject", url: `${siteConfig.url}/oxenn-mark.svg` } }) }} />
        <ThemeProvider initialLanguage={locale}>
          <RouteAwareAuthProvider>
            <div id="page-content" tabIndex={-1}>
              {children}
            </div>
            <FloatingSidebar />
            <GlobalNavigationControls />
          </RouteAwareAuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
