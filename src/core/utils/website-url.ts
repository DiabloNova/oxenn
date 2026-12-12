import { getDomain } from "tldts";

export interface NormalizedWebsiteAddress {
  domain: string;
  normalizedUrl: string;
}

const RESERVED_HOST_SUFFIXES = [
  "localhost",
  "local",
  "internal",
  "test",
  "example",
  "invalid",
  "arpa",
  "onion",
  "alt",
];

function canonicalHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "");
}

function isIpLiteral(hostname: string): boolean {
  // WHATWG URL canonicalizes non-standard IPv4 forms before exposing hostname.
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return true;
  // URL.hostname retains brackets for IPv6 literals.
  return hostname.startsWith("[") && hostname.endsWith("]");
}

function isPublicDnsHostname(hostname: string): boolean {
  if (!hostname || hostname.length > 253 || isIpLiteral(hostname)) return false;

  const labels = hostname.split(".");
  if (labels.length < 2) return false;

  // Reject malformed DNS labels instead of accepting browser-specific host syntax.
  if (labels.some((label) =>
    !label ||
    label.length > 63 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
  )) return false;

  return !RESERVED_HOST_SUFFIXES.some((suffix) =>
    hostname === suffix || hostname.endsWith(`.${suffix}`)
  );
}

function parseWebsiteInput(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  const input = value.trim();
  if (!input) return null;

  try {
    // A bare hostname is treated as HTTPS. An explicitly supplied scheme must
    // be HTTP(S); never reinterpret another scheme as a hostname.
    const hasExplicitScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(input);
    if (!hasExplicitScheme && /^[a-z][a-z0-9+.-]*:/i.test(input) && !/^[a-z0-9.-]+:\d+(?:[/?#]|$)/i.test(input)) {
      return null;
    }
    const candidate = hasExplicitScheme ? input : `https://${input}`;
    const authority = candidate.match(/^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i)?.[1] ?? "";
    if (authority.includes("@") || authority.endsWith(":")) return null;
    const parsed = new URL(candidate);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password
    ) return null;

    const hostname = canonicalHostname(parsed.hostname);
    if (!isPublicDnsHostname(hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function normalizeWebsiteUrl(value: unknown): NormalizedWebsiteAddress | null {
  const parsed = parseWebsiteInput(value);
  if (!parsed) return null;

  const hostname = canonicalHostname(parsed.hostname);
  // www is ignored only for the canonical lookup key. The stored origin keeps
  // the actual hostname the user supplied (apart from DNS case/trailing dot).
  // Strip the leading www. when tldts can identify a registrable domain
  // in the remainder. Keep it only for bare public suffixes such as com or co.uk.
  const withoutWww = hostname.replace(/^www\./, "");
  const domain = hostname.startsWith("www.") && getDomain(withoutWww) === null
    ? hostname
    : withoutWww;
  if (!domain) return null;

  return {
    domain,
    normalizedUrl: `${parsed.protocol}//${hostname}${parsed.port ? `:${parsed.port}` : ""}`,
  };
}

export function normalizeWebsiteDomain(value: unknown): string | null {
  return normalizeWebsiteUrl(value)?.domain ?? null;
}
