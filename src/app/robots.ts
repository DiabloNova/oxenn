import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

const locales = ["fa", "en"] as const;

// Keep authenticated, account, and internal application routes out of crawler
// discovery while leaving all public marketing and documentation pages open.
const privatePaths = [
  "dashboard",
  "login",
  "register",
  "forgot-password",
  "verify-email",
  "profile",
  "settings",
  "invoice",
  "design-system",
] as const;

export default function robots(): MetadataRoute.Robots {
  const disallow = [
    "/api",
    ...locales.flatMap((locale) =>
      privatePaths.map((path) => `/${locale}/${path}`),
    ),
  ];

  return {
    rules: [
      {
        userAgent: "*",
        // Public documentation articles load their body from this read-only endpoint.
        // Keep the broader API restriction while allowing this narrowly scoped path.
        allow: ["/", "/api/v1/docs?"],
        disallow,
      },
    ],
    sitemap: new URL("/sitemap.xml", siteConfig.url).toString(),
  };
}
