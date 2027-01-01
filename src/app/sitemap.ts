import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

const locales = ["fa", "en"] as const;

// Keep this list limited to implemented public marketing routes.
// Authenticated dashboard and account routes must never enter the public sitemap.
const publicPaths = [
  "",
  "about",
  "blog",
  "contact",
  "features",
  "industries",
  "pricing",
  "privacy",
  "public-docs",
  "resources",
  "solutions",
  "solutions/aeo",
  "solutions/geo",
  "solutions/protection",
  "solutions/radar",
] as const;

function localizedUrl(locale: (typeof locales)[number], path: string): string {
  const suffix = path ? `/${path}` : "";
  return new URL(`/${locale}${suffix}`, siteConfig.url).toString();
}

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPaths.flatMap((path) =>
    locales.map((locale) => ({
      url: localizedUrl(locale, path),
      alternates: {
        languages: Object.fromEntries(
          locales.map((alternateLocale) => [
            alternateLocale,
            localizedUrl(alternateLocale, path),
          ]),
        ),
      },
    })),
  );
}
