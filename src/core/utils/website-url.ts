export interface NormalizedWebsiteAddress {
  domain: string;
  normalizedUrl: string;
}

function parseWebsiteInput(value: string): URL | null {
  const input = value.trim();
  if (!input) return null;
  try {
    const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `https://${input}`;
    const parsed = new URL(candidate);
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
        !parsed.hostname || parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

function canonicalHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "");
}

export function normalizeWebsiteUrl(value: string): NormalizedWebsiteAddress | null {
  const parsed = parseWebsiteInput(value);
  if (!parsed) return null;
  const hostname = canonicalHostname(parsed.hostname);
  const domain = hostname.replace(/^www\./, "");
  if (!domain || domain === "www") return null;
  return { domain, normalizedUrl: `${parsed.protocol}//${hostname}${parsed.port ? `:${parsed.port}` : ""}` };
}

export function normalizeWebsiteDomain(value: string): string | null {
  const parsed = parseWebsiteInput(value);
  if (!parsed) return null;
  const domain = canonicalHostname(parsed.hostname).replace(/^www\./, "");
  return !domain || domain === "www" ? null : domain;
}
