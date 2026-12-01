export interface NormalizedWebsiteAddress {
  /** Canonical lookup key used by websites.domain. */
  domain: string;
  /** Canonical origin that retains the user's actual hostname (including www). */
  normalizedUrl: string;
}

function parseWebsiteInput(value: string): URL | null {
  const input = value.trim();
  if (!input) return null;

  try {
    const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(input)
      ? input
      : `https://${input}`;
    const parsed = new URL(candidate);

    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function canonicalHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "");
}

/**
 * Normalize a user-supplied absolute URL or bare domain for initial Website
 * provisioning. The lookup key may omit www, but the persisted origin keeps
 * the actual hostname so URL comparisons continue to use the real host.
 */
export function normalizeWebsiteUrl(value: string): NormalizedWebsiteAddress | null {
  const parsed = parseWebsiteInput(value);
  if (!parsed) return null;

  const hostname = canonicalHostname(parsed.hostname);
  const domain = hostname.replace(/^www\./, "");
  if (!domain || domain === "www") return null;

  return {
    domain,
    normalizedUrl: `${parsed.protocol}//${hostname}${parsed.port ? `:${parsed.port}` : ""}`
  };
}

/**
 * Produce the exact websites.domain lookup key from either a bare domain or
 * an HTTP(S) URL. This must stay symmetric with normalizeWebsiteUrl().
 */
export function normalizeWebsiteDomain(value: string): string | null {
  const parsed = parseWebsiteInput(value);
  if (!parsed) return null;

  const domain = canonicalHostname(parsed.hostname).replace(/^www\./, "");
  return !domain || domain === "www" ? null : domain;
}
