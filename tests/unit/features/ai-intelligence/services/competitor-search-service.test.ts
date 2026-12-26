import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BraveSearchProvider,
  CompetitorSearchService,
  ExaSearchProvider,
  TavilySearchProvider,
  type CompetitorSearchProvider,
} from "@/features/ai-intelligence/services/competitor-search-service";

function provider(
  id: CompetitorSearchProvider["id"],
  search: CompetitorSearchProvider["search"],
): CompetitorSearchProvider {
  return { id, isConfigured: () => true, search };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("CompetitorSearchService", () => {
  it("normalizes and deduplicates registrable domains, excludes the brand and known directories", async () => {
    vi.stubEnv("COMPETITOR_SEARCH_PROVIDER_ORDER", "brave");
    const search = vi.fn().mockResolvedValue([
      { title: "Northstar", url: "https://www.northstar.io/products", description: "A business" },
      { title: "Northstar homepage", url: "https://northstar.io/about", description: "Same domain" },
      { title: "Brand", url: "https://brand.com/contact", description: "The user's own site" },
      { title: "G2", url: "https://www.g2.com/categories", description: "Directory" },
      { title: "Other", url: "https://other.co.uk/", description: "Another business" },
      { title: "Invalid", url: "javascript:alert(1)", description: "Invalid scheme" },
    ]);
    const service = new CompetitorSearchService([provider("brave", search)]);

    const result = await service.discover({
      brandName: "Brand",
      businessSector: "technology_software",
      aliases: [],
      websiteUrl: "https://brand.com",
      country: "Germany",
      primaryLanguage: "de",
      marketScope: "global",
    });

    expect(result.provider).toBe("brave");
    expect(result.expandedGeography).toBe(false);
    expect(result.candidates.map((candidate) => candidate.domain)).toEqual([
      "northstar.io",
      "other.co.uk",
    ]);
    expect(result.candidates[0]).toMatchObject({
      provider: "brave",
      manuallyAdded: false,
      evidenceQuery: expect.stringContaining("weltweit"),
    });
    expect(result.candidates[0].evidenceQuery).toContain("(brand.com)");
  });

  it("does not broaden geography when one or two valid candidates are already found", async () => {
    vi.stubEnv("COMPETITOR_SEARCH_PROVIDER_ORDER", "tavily");
    const search = vi.fn().mockResolvedValue([
      { title: "One", url: "https://onealpha.org", description: "First" },
    ]);
    const service = new CompetitorSearchService([provider("tavily", search)]);

    const result = await service.discover({
      brandName: "Brand",
      businessSector: "technology_software",
      aliases: [],
      websiteUrl: "https://brand.com",
      country: "Germany",
      primaryLanguage: "de",
      marketScope: "regional",
    });

    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0][0].query).toContain("technology and software");
    expect(result.expansionMode).toBe("none");
    expect(result.expandedGeography).toBe(false);
    expect(result.candidates.map((candidate) => candidate.domain)).toEqual(["onealpha.org"]);
  });

  it("allows zero candidates after the single broader search", async () => {
    vi.stubEnv("COMPETITOR_SEARCH_PROVIDER_ORDER", "exa");
    const search = vi.fn().mockResolvedValue([]);
    const service = new CompetitorSearchService([provider("exa", search)]);

    const result = await service.discover({
      brandName: "Brand",
      businessSector: "technology_software",
      aliases: [],
      websiteUrl: "https://brand.com",
      country: "Germany",
      primaryLanguage: "en",
      marketScope: "regional",
    });

    expect(result.candidates).toEqual([]);
    expect(result.expandedGeography).toBe(true);
    expect(result.expansionMode).toBe("geographic");
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("widens primary-plus-international searches to global exactly once when no candidate is found", async () => {
    vi.stubEnv("COMPETITOR_SEARCH_PROVIDER_ORDER", "exa");
    const search = vi.fn().mockResolvedValue([]);
    const service = new CompetitorSearchService([provider("exa", search)]);

    const result = await service.discover({
      brandName: "Brand",
      businessSector: "technology_software",
      aliases: [],
      websiteUrl: "https://brand.com",
      country: "Germany",
      primaryLanguage: "en",
      marketScope: "primary_plus_international",
    });

    expect(search).toHaveBeenCalledTimes(2);
    expect(search.mock.calls[0][0].query).toContain("international markets");
    expect(search.mock.calls[1][0].query).toContain("worldwide");
    expect(search.mock.calls[0][0].country).toBe("");
    expect(search.mock.calls[1][0].country).toBe("");
    expect(result.expansionMode).toBe("geographic");
    expect(result.expandedGeography).toBe(true);
  });

  it("uses a broader query rather than an impossible wider geography for the global market", async () => {
    vi.stubEnv("COMPETITOR_SEARCH_PROVIDER_ORDER", "exa");
    const search = vi.fn().mockResolvedValue([]);
    const service = new CompetitorSearchService([provider("exa", search)]);

    const result = await service.discover({
      brandName: "Brand",
      businessSector: "technology_software",
      aliases: [],
      websiteUrl: "https://brand.com",
      country: "Germany",
      primaryLanguage: "en",
      marketScope: "global",
    });

    expect(search).toHaveBeenCalledTimes(2);
    expect(search.mock.calls[0][0].country).toBe("");
    expect(search.mock.calls[1][0].country).toBe("");
    expect(search.mock.calls[1][0].query).toContain("adjacent business categories");
    expect(result.candidates).toEqual([]);
    expect(result.expandedGeography).toBe(false);
    expect(result.expansionMode).toBe("query");
  });

  it("falls back to the next configured provider only when the preferred provider fails", async () => {
    vi.stubEnv("COMPETITOR_SEARCH_PROVIDER_ORDER", "brave,tavily,exa");
    const failingSearch = vi.fn().mockRejectedValue(new Error("network failure"));
    const fallbackSearch = vi.fn().mockResolvedValue([
      { title: "Candidate", url: "https://candidate.net", description: "Evidence" },
    ]);
    const unusedSearch = vi.fn();
    const service = new CompetitorSearchService([
      provider("brave", failingSearch),
      provider("tavily", fallbackSearch),
      provider("exa", unusedSearch),
    ]);

    const result = await service.discover({
      brandName: "Brand",
      businessSector: "technology_software",
      aliases: [],
      websiteUrl: "https://brand.com",
      country: "Germany",
      primaryLanguage: "en",
      marketScope: "global",
    });

    expect(result.provider).toBe("tavily");
    expect(failingSearch).toHaveBeenCalledTimes(1);
    expect(fallbackSearch).toHaveBeenCalledTimes(1);
    expect(unusedSearch).not.toHaveBeenCalled();
  });

  it("fails closed when no search provider is configured", async () => {
    vi.stubEnv("COMPETITOR_SEARCH_PROVIDER_ORDER", "brave,tavily,exa");
    const service = new CompetitorSearchService([
      { id: "brave", isConfigured: () => false, search: vi.fn() },
      { id: "tavily", isConfigured: () => false, search: vi.fn() },
      { id: "exa", isConfigured: () => false, search: vi.fn() },
    ]);

    await expect(service.discover({
      brandName: "Brand",
      businessSector: "technology_software",
      aliases: [],
      websiteUrl: "https://brand.com",
      country: "Germany",
      primaryLanguage: "en",
      marketScope: "global",
    })).rejects.toThrow("COMPETITOR_SEARCH_NOT_CONFIGURED");
  });
});

describe("competitor search provider API adapters", () => {
  it("uses Brave's documented endpoint, authentication header and locale parameters", async () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "brave-test-key");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      web: { results: [{ title: "Northstar", url: "https://northstar.io", description: "Result" }] },
    }), { status: 200 }));
    const adapter = new BraveSearchProvider(fetcher as unknown as typeof fetch);

    const results = await adapter.search({
      query: "competitors",
      country: "DE",
      language: "de",
      limit: 8,
    });

    const [url, init] = fetcher.mock.calls[0];
    expect(String(url)).toContain("https://api.search.brave.com/res/v1/web/search?");
    expect(String(url)).toContain("country=DE");
    expect(String(url)).toContain("search_lang=de");
    expect(new Headers(init?.headers).get("X-Subscription-Token")).toBe("brave-test-key");
    expect(results).toEqual([{ title: "Northstar", url: "https://northstar.io", description: "Result" }]);
  });

  it("uses Tavily's basic search mode without fetching full page content", async () => {
    vi.stubEnv("TAVILY_API_KEY", "tavily-test-key");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ title: "Northstar", url: "https://northstar.io", content: "Result excerpt" }],
    }), { status: 200 }));
    const adapter = new TavilySearchProvider(fetcher as unknown as typeof fetch);

    const results = await adapter.search({
      query: "competitors",
      country: "Germany",
      language: "de",
      limit: 8,
    });

    const init = fetcher.mock.calls[0][1];
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(fetcher.mock.calls[0][0]).toBe("https://api.tavily.com/search");
    expect(body).toMatchObject({
      api_key: "tavily-test-key",
      query: "competitors",
      search_depth: "basic",
      max_results: 8,
      include_answer: false,
      include_raw_content: false,
    });
    expect(body).not.toHaveProperty("country");
    expect(results[0].description).toBe("Result excerpt");
  });

  it("uses Exa Lite with highlights and sends location only as an ISO country code", async () => {
    vi.stubEnv("EXA_API_KEY", "exa-test-key");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ title: "Northstar", url: "https://northstar.io", highlights: ["Relevant excerpt"] }],
    }), { status: 200 }));
    const adapter = new ExaSearchProvider(fetcher as unknown as typeof fetch);

    const results = await adapter.search({
      query: "competitors",
      country: "DE",
      language: "de",
      limit: 8,
    });

    const init = fetcher.mock.calls[0][1];
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(fetcher.mock.calls[0][0]).toBe("https://api.exa.ai/search");
    expect(new Headers(init?.headers).get("x-api-key")).toBe("exa-test-key");
    expect(body).toMatchObject({
      query: "competitors",
      type: "lite",
      numResults: 8,
      userLocation: "DE",
      contents: { highlights: true },
    });
    expect(results[0].description).toBe("Relevant excerpt");
  });
});
