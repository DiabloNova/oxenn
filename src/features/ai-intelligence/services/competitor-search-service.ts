import { getDomain } from "tldts";
import { normalizeWebsiteUrl } from "@/core/utils/website-url";
import { CompetitorClassificationService } from "./competitor-classification-service";
import { getBusinessSectorSearchTerm, type BusinessSector } from "@/config/business-sectors";

export type CompetitorSearchProviderId = "brave" | "tavily" | "exa";

export interface CompetitorSearchRequest {
  brandName: string;
  businessSector: BusinessSector;
  aliases: string[];
  websiteUrl: string;
  country: string;
  marketCity?: string;
  marketRegion?: string;
  primaryLanguage: string;
  marketScope: "global" | "primary_plus_international" | "countrywide" | "regional" | "local";
}

export interface CompetitorSearchCandidate {
  domain: string;
  name: string;
  url: string;
  title: string;
  description: string;
  provider: CompetitorSearchProviderId;
  rank: number;
  evidenceQuery: string;
  manuallyAdded: boolean;
}

export interface CompetitorSearchResult {
  candidates: CompetitorSearchCandidate[];
  provider: CompetitorSearchProviderId;
  expandedGeography: boolean;
  expansionMode: "none" | "geographic" | "failed";
  searchedAt: string;
}

export interface CompetitorSearchProviderRequest {
  query: string;
  country: string;
  language: string;
  limit: number;
}

export interface CompetitorSearchProviderResult {
  title: string;
  url: string;
  description: string;
}

export interface CompetitorSearchProvider {
  readonly id: CompetitorSearchProviderId;
  isConfigured(): boolean;
  search(request: CompetitorSearchProviderRequest): Promise<CompetitorSearchProviderResult[]>;
}

type Fetcher = typeof fetch;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  if (!response.ok) {
    throw new Error(`Search provider returned HTTP ${response.status}.`);
  }
  const value: unknown = await response.json();
  if (!isRecord(value)) throw new Error("Search provider returned an invalid response.");
  return value;
}

function resultArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function mapResult(value: Record<string, unknown>): CompetitorSearchProviderResult | null {
  const title = asString(value.title).trim();
  const url = asString(value.url).trim();
  const description = asString(value.description || value.content || value.text).trim();
  if (!url) return null;
  return { title, url, description: description.slice(0, 700) };
}

export class BraveSearchProvider implements CompetitorSearchProvider {
  public readonly id = "brave" as const;
  public constructor(private readonly fetcher: Fetcher = fetch) {}
  public isConfigured(): boolean { return Boolean(process.env.BRAVE_SEARCH_API_KEY?.trim()); }

  public async search(request: CompetitorSearchProviderRequest): Promise<CompetitorSearchProviderResult[]> {
    const key = process.env.BRAVE_SEARCH_API_KEY?.trim();
    if (!key) throw new Error("Brave Search is not configured.");
    const countryCode = /^[a-z]{2}$/i.test(request.country.trim())
      ? request.country.trim().toUpperCase()
      : null;
    const params = new URLSearchParams({
      q: request.query,
      count: String(Math.min(Math.max(request.limit, 1), 20)),
      search_lang: request.language === "other" ? "en" : request.language,
      result_filter: "web",
      ...(countryCode ? { country: countryCode } : {}),
    });
    const response = await this.fetcher(`https://api.search.brave.com/res/v1/web/search?${params.toString()}`, {
      method: "GET",
      headers: { "X-Subscription-Token": key, Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    const data = await readJson(response);
    const web = isRecord(data.web) ? data.web : {};
    return resultArray(web.results).map(mapResult).filter((item): item is CompetitorSearchProviderResult => item !== null);
  }
}

export class TavilySearchProvider implements CompetitorSearchProvider {
  public readonly id = "tavily" as const;
  public constructor(private readonly fetcher: Fetcher = fetch) {}
  public isConfigured(): boolean { return Boolean(process.env.TAVILY_API_KEY?.trim()); }

  public async search(request: CompetitorSearchProviderRequest): Promise<CompetitorSearchProviderResult[]> {
    const key = process.env.TAVILY_API_KEY?.trim();
    if (!key) throw new Error("Tavily is not configured.");
    const response = await this.fetcher("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        api_key: key,
        query: request.query,
        ...(/^[a-z]{2}$/i.test(request.country.trim())
          ? { country: request.country.trim().toUpperCase() }
          : {}),
        search_depth: "basic",
        max_results: Math.min(Math.max(request.limit, 1), 20),
        include_answer: false,
        include_raw_content: false,
      }),
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    const data = await readJson(response);
    return resultArray(data.results).map((item) => mapResult({
      title: item.title,
      url: item.url,
      content: item.content,
    })).filter((item): item is CompetitorSearchProviderResult => item !== null);
  }
}

export class ExaSearchProvider implements CompetitorSearchProvider {
  public readonly id = "exa" as const;
  public constructor(private readonly fetcher: Fetcher = fetch) {}
  public isConfigured(): boolean { return Boolean(process.env.EXA_API_KEY?.trim()); }

  public async search(request: CompetitorSearchProviderRequest): Promise<CompetitorSearchProviderResult[]> {
    const key = process.env.EXA_API_KEY?.trim();
    if (!key) throw new Error("Exa is not configured.");
    const country = /^[a-z]{2}$/i.test(request.country.trim()) ? request.country.trim().toUpperCase() : undefined;
    const response = await this.fetcher("https://api.exa.ai/search", {
      method: "POST",
      headers: { "x-api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: request.query,
        type: "lite",
        numResults: Math.min(Math.max(request.limit, 1), 20),
        ...(country ? { userLocation: country } : {}),
        contents: { highlights: true },
      }),
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    const data = await readJson(response);
    return resultArray(data.results).map((item) => {
      const highlights = Array.isArray(item.highlights)
        ? item.highlights.filter((entry): entry is string => typeof entry === "string").join(" ")
        : "";
      return mapResult({
        title: item.title,
        url: item.url,
        description: highlights || item.text,
      });
    }).filter((item): item is CompetitorSearchProviderResult => item !== null);
  }
}

function getProviderOrder(): CompetitorSearchProviderId[] {
  const allowed: CompetitorSearchProviderId[] = ["brave", "tavily", "exa"];
  const configured = process.env.COMPETITOR_SEARCH_PROVIDER_ORDER
    ?.split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item): item is CompetitorSearchProviderId => allowed.includes(item as CompetitorSearchProviderId));
  const order = configured?.length ? configured : allowed;
  return [...new Set(order)];
}

type MarketScope = CompetitorSearchRequest["marketScope"];

const BROADER_MARKET_SCOPE: Partial<Record<MarketScope, MarketScope>> = {
  local: "regional",
  regional: "countrywide",
  countrywide: "global",
};

function getProviderCountry(scope: MarketScope, country: string): string {
  return scope === "global" || scope === "primary_plus_international" ? "" : country;
}

function buildQuery(request: CompetitorSearchRequest, expanded: boolean, websiteDomain: string): string {
  const brand = request.brandName.trim().replace(/["']/g, "");
  const country = request.country.trim().replace(/["']/g, "");
  const city = (request.marketCity ?? "").trim().replace(/["\x27]/g, "");
  const region = (request.marketRegion ?? "").trim().replace(/["\x27]/g, "");
  const aliases = request.aliases.slice(0, 3).map((alias) => alias.trim()).filter(Boolean);
  const identity = [brand, ...aliases, `(${websiteDomain})`].join(" ");
  const sector = getBusinessSectorSearchTerm(request.businessSector, request.primaryLanguage);
  const subject = request.primaryLanguage === "fa"
    ? `${identity} در حوزه ${sector}`
    : `${identity} in the ${sector} sector`;
  const effectiveScope = expanded
    ? (BROADER_MARKET_SCOPE[request.marketScope] ?? request.marketScope)
    : request.marketScope;
  const worldwide = effectiveScope === "global";
  const scope = effectiveScope === "local" ? "local"
    : effectiveScope === "regional" ? "regional"
      : effectiveScope === "primary_plus_international" ? "international"
        : effectiveScope === "countrywide" ? "countrywide" : "global";
  const expansionTerms = expanded
    ? request.primaryLanguage === "fa"
      ? "، همچنین حوزه‌های نزدیک، محصولات جایگزین و راهکارهای مشابه"
      : ", including adjacent business categories, substitute products and alternative solutions"
    : "";

  const templates: Record<string, (subjectText: string, place: string) => string> = {
    fa: (subjectText, place) => worldwide
      ? `کسب‌وکارها و برندهای رقیب ${subjectText} و جایگزین‌های مرتبط در بازارهای جهانی${expansionTerms}`
      : `کسب‌وکارها و برندهای رقیب ${subjectText} یا جایگزین‌های آن در ${place}${scope === "local" ? " به‌صورت محلی" : scope === "regional" ? " در سطح منطقه‌ای" : scope === "international" ? " و بازارهای بین‌المللی" : ""}${expansionTerms}`,
    de: (subjectText, place) => worldwide
      ? `Unternehmen und Marken, die mit ${subjectText} konkurrieren oder Alternativen anbieten weltweit${expansionTerms}`
      : `Unternehmen und Marken, die mit ${subjectText} konkurrieren oder Alternativen anbieten in ${place}${scope === "local" ? " lokal" : scope === "regional" ? " regional" : scope === "international" ? " und auf internationalen Märkten" : ""}${expansionTerms}`,
    fr: (subjectText, place) => worldwide
      ? `entreprises et marques concurrentes de ${subjectText} ou proposant des alternatives dans le monde${expansionTerms}`
      : `entreprises et marques concurrentes de ${subjectText} ou proposant des alternatives en ${place}${scope === "local" ? " au niveau local" : scope === "regional" ? " au niveau régional" : scope === "international" ? " et sur les marchés internationaux" : ""}${expansionTerms}`,
    es: (subjectText, place) => worldwide
      ? `empresas y marcas competidoras de ${subjectText} o que ofrecen alternativas en todo el mundo${expansionTerms}`
      : `empresas y marcas competidoras de ${subjectText} o que ofrecen alternativas en ${place}${scope === "local" ? " a nivel local" : scope === "regional" ? " a nivel regional" : scope === "international" ? " y mercados internacionales" : ""}${expansionTerms}`,
    tr: (subjectText, place) => worldwide
      ? `${subjectText} ile rekabet eden veya alternatif sunan işletmeler ve markalar dünya genelinde${expansionTerms}`
      : `${subjectText} ile rekabet eden veya alternatif sunan işletmeler ve markalar ${place}${scope === "local" ? " yerel ölçekte" : scope === "regional" ? " bölgesel ölçekte" : scope === "international" ? " ve uluslararası pazarlarda" : ""}${expansionTerms}`,
    ar: (subjectText, place) => worldwide
      ? `الشركات والعلامات التجارية المنافسة لـ ${subjectText} أو التي تقدم بدائل في الأسواق العالمية${expansionTerms}`
      : `الشركات والعلامات التجارية المنافسة لـ ${subjectText} أو التي تقدم بدائل في ${place}${scope === "local" ? " محليًا" : scope === "regional" ? " إقليميًا" : scope === "international" ? " والأسواق الدولية" : ""}${expansionTerms}`,
  };

  const place = scope === "local"
    ? [city, region, country].filter(Boolean).join(", ")
    : scope === "regional"
      ? [region, country].filter(Boolean).join(", ")
      : country || "the selected market";
  const query = templates[request.primaryLanguage]
    ? templates[request.primaryLanguage](subject, place)
    : worldwide
      ? `businesses and brands competing with or offering alternatives to ${subject} worldwide${expansionTerms}`
      : `businesses and brands competing with or offering alternatives to ${subject} in ${place}${scope === "local" ? " locally" : scope === "regional" ? " regionally" : scope === "international" ? " and in international markets" : ""}${expansionTerms}`;
  const leadershipTerms: Record<string, string> = {
    fa: "برندهای معتبر، موفق و پیشرو در بازار",
    de: "etablierte, erfolgreiche und führende Marken",
    fr: "marques établies, performantes et leaders",
    es: "marcas consolidadas, exitosas y líderes",
    tr: "köklü, başarılı ve lider markalar",
    ar: "العلامات التجارية الراسخة والناجحة والرائدة",
  };
  return (query + " " + (leadershipTerms[request.primaryLanguage] ?? "established, successful and leading brands")).slice(0, 600);
}

function toCandidate(
  result: CompetitorSearchProviderResult,
  provider: CompetitorSearchProviderId,
  rank: number,
  query: string,
  ownDomain: string,
  classification: CompetitorClassificationService,
): CompetitorSearchCandidate | null {
  const normalized = normalizeWebsiteUrl(result.url);
  if (!normalized) return null;

  const registrableDomain = getDomain(normalized.domain) ?? normalized.domain;
  const ownRegistrableDomain = getDomain(ownDomain) ?? ownDomain;
  const sourceUrl = new URL(result.url);
  sourceUrl.search = "";
  sourceUrl.hash = "";
  if (!registrableDomain || registrableDomain === ownRegistrableDomain) return null;

  const category = classification.classify(registrableDomain);
  if (category.classification !== "unknown") return null;

  const name = result.title.trim() || registrableDomain;
  return {
    domain: registrableDomain,
    name: name.slice(0, 160),
    url: sourceUrl.toString(),
    title: result.title.trim().slice(0, 240),
    description: result.description.trim().slice(0, 500),
    provider,
    rank,
    evidenceQuery: query,
    manuallyAdded: false,
  };
}

function mergeCandidates(
  existing: CompetitorSearchCandidate[],
  incoming: CompetitorSearchCandidate[],
): CompetitorSearchCandidate[] {
  const byDomain = new Map<string, CompetitorSearchCandidate>();
  for (const candidate of [...existing, ...incoming]) {
    if (!byDomain.has(candidate.domain)) byDomain.set(candidate.domain, candidate);
  }
  return [...byDomain.values()].slice(0, 6);
}

/**
 * Search-first competitor discovery. Search results are unverified suggestions:
 * no candidate is persisted or declared a confirmed competitor by this service.
 */
export class CompetitorSearchService {
  private readonly providers: CompetitorSearchProvider[];
  private readonly classification = new CompetitorClassificationService();

  public constructor(providers?: CompetitorSearchProvider[]) {
    this.providers = providers ?? [
      new BraveSearchProvider(),
      new TavilySearchProvider(),
      new ExaSearchProvider(),
    ];
  }

  public isConfigured(): boolean {
    return getProviderOrder().some((id) =>
      this.providers.some((provider) => provider.id === id && provider.isConfigured()),
    );
  }

  private async searchWithFallback(request: CompetitorSearchProviderRequest): Promise<{
    provider: CompetitorSearchProvider;
    results: CompetitorSearchProviderResult[];
  }> {
    const configured = getProviderOrder()
      .map((id) => this.providers.find((provider) => provider.id === id))
      .filter((provider): provider is CompetitorSearchProvider => Boolean(provider && provider.isConfigured()));

    if (configured.length === 0) {
      throw new Error("COMPETITOR_SEARCH_NOT_CONFIGURED");
    }

    for (const provider of configured) {
      try {
        return { provider, results: await provider.search(request) };
      } catch {
        // Try the next configured provider; never expose upstream error details.
      }
    }
    throw new Error("COMPETITOR_SEARCH_PROVIDER_UNAVAILABLE");
  }

  public async discover(input: CompetitorSearchRequest): Promise<CompetitorSearchResult> {
    const website = normalizeWebsiteUrl(input.websiteUrl);
    if (!website) throw new Error("INVALID_COMPETITOR_SEARCH_WEBSITE");

    const initialQuery = buildQuery(input, false, website.domain);
    const first = await this.searchWithFallback({
      query: initialQuery,
      country: getProviderCountry(input.marketScope, input.country),
      language: input.primaryLanguage,
      limit: 20,
    });
    const initialCandidates = first.results
      .map((result, index) => toCandidate(result, first.provider.id, index + 1, initialQuery, website.domain, this.classification))
      .filter((candidate): candidate is CompetitorSearchCandidate => candidate !== null);

    let candidates = mergeCandidates([], initialCandidates);
    let resultProvider = first.provider.id;
    let expansionMode: CompetitorSearchResult["expansionMode"] = "none";

    // Expand exactly one geographic level after zero valid initial candidates.
    // International scopes are already the widest and are searched only once.
    if (candidates.length === 0) {
      const broaderScope = BROADER_MARKET_SCOPE[input.marketScope];
      if (broaderScope) {
        const expandedQuery = buildQuery(input, true, website.domain);
        try {
          const expanded = await this.searchWithFallback({
            query: expandedQuery,
            country: getProviderCountry(broaderScope, input.country),
            language: input.primaryLanguage,
            limit: 20,
          });
          const expandedCandidates = expanded.results
            .map((result, index) => toCandidate(result, expanded.provider.id, index + 1, expandedQuery, website.domain, this.classification))
            .filter((candidate): candidate is CompetitorSearchCandidate => candidate !== null);
          candidates = mergeCandidates(candidates, expandedCandidates);
          resultProvider = expanded.provider.id;
          expansionMode = "geographic";
        } catch {
          // A technical failure is never represented as a valid zero-result search.
          expansionMode = "failed";
        }
      }
    }

    return {
      candidates,
      provider: resultProvider,
      expandedGeography: expansionMode === "geographic",
      expansionMode,
      searchedAt: new Date().toISOString(),
    };
  }
}
