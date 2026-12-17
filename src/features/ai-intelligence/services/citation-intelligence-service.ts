import {
  CitationSource,
  CitationOccurrence,
  CitationSourceClassification,
  Brand,
  Competitor,
  AuditMetadata,
  AIVisibilityAudit,
  PromptExecution
} from "../domain/types";
import { getCanonicalHostname } from "../domain/hostname";
import {
  CitationIntelligenceRepository,
  BrandRepository,
  CompetitorRepository,
  AIVisibilityAuditRepository,
  PromptIntelligenceRepository
} from "../repositories";
import type { AIVisibilityGroundingSource } from "../../../services/ai/ai-visibility-provider";

export class CitationIntelligenceService {
  private repo: CitationIntelligenceRepository;
  private brandRepo: BrandRepository;
  private compRepo: CompetitorRepository;
  private auditRepo: AIVisibilityAuditRepository;
  private executionRepo: PromptIntelligenceRepository;

  constructor(
    repo?: CitationIntelligenceRepository,
    brandRepo?: BrandRepository,
    compRepo?: CompetitorRepository,
    auditRepo?: AIVisibilityAuditRepository,
    executionRepo?: PromptIntelligenceRepository
  ) {
    this.repo = repo || new CitationIntelligenceRepository();
    this.brandRepo = brandRepo || new BrandRepository();
    this.compRepo = compRepo || new CompetitorRepository();
    this.auditRepo = auditRepo || new AIVisibilityAuditRepository();
    this.executionRepo = executionRepo || new PromptIntelligenceRepository();
  }

  /**
   * Safe, deterministic URL normalization and tracking parameters stripping
   */
  public normalizeUrl(urlText: string): string {
    let trimmed = urlText.trim();
    if (!trimmed) return "";

    try {
      if (!/^https?:\/\//i.test(trimmed)) {
        trimmed = `https://${trimmed}`;
      }
      const parsed = new URL(trimmed);
      let host = parsed.hostname.toLowerCase();
      if (host.startsWith("www.")) {
        host = host.substring(4);
      }

      let pathname = parsed.pathname;
      if (pathname.endsWith("/") && pathname.length > 1) {
        pathname = pathname.substring(0, pathname.length - 1);
      }

      // Strips common tracking parameters but preserves semantically meaningful ones
      const searchParams = new URLSearchParams();
      parsed.searchParams.forEach((val, key) => {
        const lowerKey = key.toLowerCase();
        if (
          !lowerKey.startsWith("utm_") &&
          lowerKey !== "fbclid" &&
          lowerKey !== "gclid" &&
          lowerKey !== "yc_delivery"
        ) {
          searchParams.append(key, val);
        }
      });

      const searchStr = searchParams.toString();
      return `${parsed.protocol}//${host}${pathname}${searchStr ? "?" + searchStr : ""}`;
    } catch {
      return trimmed.toLowerCase();
    }
  }

  /** Discovers citations from a persisted successful prompt execution. */
  public async discoverCitationsFromExecution(organizationId: string, executionId: string, groundingSources: AIVisibilityGroundingSource[] = []): Promise<CitationOccurrence[]> {
    const execution: PromptExecution | null = await this.executionRepo.findExecutionById(organizationId, executionId);
    if (!execution) throw new Error("Citation discovery requires an execution belonging to the current workspace.");
    if (execution.organizationId !== organizationId) throw new Error("Citation discovery cannot use an execution owned by another workspace.");
    if (execution.status !== "succeeded" || !execution.responseText || !execution.executedAt) {
      throw new Error("Citation discovery requires a successful execution with a response and execution timestamp.");
    }
    if (execution.responseOrigin !== "live") {
      throw new Error("Citation discovery requires a live provider response; simulated or unverified executions cannot create citation evidence.");
    }
    if (!execution.resolvedPromptText.trim() || !execution.provider.trim() || !execution.model.trim()) {
      throw new Error("Citation discovery requires resolved prompt text and engine identity from the execution.");
    }

    // Free-form model output may contain invented URLs. Only explicit provider
    // grounding metadata can create citation occurrences.
    if (groundingSources.length === 0) return [];
    const brandsRes = await this.brandRepo.findByOrganizationId(organizationId);
    const onlyBrand = brandsRes.data.length === 1 ? brandsRes.data[0] : null;
    const profileValue = onlyBrand?.properties?.brandProfile;
    const profile = profileValue && typeof profileValue === "object"
      ? profileValue as Record<string, unknown>
      : null;
    const sectionReviewsValue = profile?.sectionReviews;
    const sectionReviews = sectionReviewsValue && typeof sectionReviewsValue === "object"
      ? sectionReviewsValue as Record<string, unknown>
      : null;
    const identityReviewValue = sectionReviews?.identity;
    const identityReview = identityReviewValue && typeof identityReviewValue === "object"
      ? identityReviewValue as Record<string, unknown>
      : null;
    const activeBrand = identityReview?.status === "user-confirmed" ? onlyBrand : null;

    const compsRes = await this.compRepo.findByOrganizationId(organizationId);
    const competitors = compsRes.data;
    const existing = await this.repo.findOccurrencesByExecutionId(organizationId, executionId);
    const existingPositions = new Set(existing.map(item => item.citationPosition));
    const occurrences: CitationOccurrence[] = [];
    const occurredAt = new Date(execution.executedAt);
    if (Number.isNaN(occurredAt.getTime())) throw new Error("Prompt execution has an invalid executedAt timestamp.");

    for (let matchIndex = 0; matchIndex < groundingSources.length; matchIndex += 1) {
      const groundedSource = groundingSources[matchIndex];
      const sanitizedUrl = groundedSource.url;
      const normalizedUrl = this.normalizeUrl(sanitizedUrl);
      if (!normalizedUrl) continue;
      let domain: string;
      try { domain = new URL(normalizedUrl).hostname.toLowerCase(); } catch { continue; }

      const citationPosition = matchIndex + 1;
      if (existingPositions.has(citationPosition)) continue;
      const classification = this.classifyDomain(domain, activeBrand, competitors);
      const now = new Date().toISOString();
      let source = await this.repo.findSourceByUrl(organizationId, normalizedUrl);
      if (!source) {
        source = {
          id: crypto.randomUUID(), organizationId, domain, canonicalUrl: normalizedUrl, classification,
          qualityScore: this.evaluateCitationQuality(sanitizedUrl, execution.responseText, activeBrand),
          authorityScore: this.evaluateCitationAuthority(domain, classification),
          firstSeenAt: now, lastSeenAt: now, occurrenceCount: 0, createdAt: now, updatedAt: now,
        };
      }
      source.classification = classification;
      source = await this.repo.saveSource(source);

      const excerptText = groundedSource.excerpt?.trim() || groundedSource.title?.trim() || undefined;
      const occurrence: CitationOccurrence = {
        id: crypto.randomUUID(), organizationId, sourceId: source.id, executionId: execution.id,
        engineId: `${execution.provider}:${execution.model}`, promptText: execution.resolvedPromptText,
        citationPosition, excerptText, sentimentScore: 0,
        isBrandMentioned: Boolean(activeBrand && execution.responseText.toLowerCase().includes(activeBrand.name.toLowerCase())),
        occurredAt, createdAt: new Date(),
      };
      const saved = await this.repo.saveOccurrence(occurrence);
      if (!saved) continue;
      existingPositions.add(citationPosition);
      occurrences.push(saved);
    }
    return occurrences;
  }

  /**
   * Rule-based extensible Citation Classifier
   */
  public classifyDomain(
    domain: string,
    brand: Brand | null,
    competitors: Competitor[]
  ): CitationSourceClassification {
    const lowerDomain = getCanonicalHostname(domain) ?? domain.trim().toLowerCase().replace(/^www\./, "");

    // Check owned Brand domain. Legacy bare domains are normalized safely; malformed
    // values fail closed and cannot claim ownership.
    const brandHost = brand?.website ? getCanonicalHostname(brand.website) : null;
    if (brandHost && (lowerDomain === brandHost || lowerDomain.endsWith("." + brandHost))) {
      return "owned";
    }

    // Check competitor domains using the same boundary-aware hostname normalization.
    for (const comp of competitors) {
      const compHost = comp.domain ? getCanonicalHostname(comp.domain) : null;
      if (compHost && (lowerDomain === compHost || lowerDomain.endsWith("." + compHost))) {
        return "competitor";
      }
    }

    // Government domains
    if (lowerDomain.endsWith(".gov") || lowerDomain.endsWith(".mil") || lowerDomain.endsWith(".gov.ir")) {
      return "government";
    }

    // Academic research domains
    if (lowerDomain.endsWith(".edu") || lowerDomain.endsWith(".ac.ir") || lowerDomain.endsWith(".edu.ir")) {
      return "academic_research";
    }

    // Reference & Encyclopedia
    if (
      lowerDomain.includes("wikipedia.org") ||
      lowerDomain.includes("britannica.com") ||
      lowerDomain.includes("encyclopedia.com")
    ) {
      return "reference_encyclopedia";
    }

    // Social networks
    if (
      lowerDomain.includes("linkedin.com") ||
      lowerDomain.includes("twitter.com") ||
      lowerDomain.includes("x.com") ||
      lowerDomain.includes("instagram.com") ||
      lowerDomain.includes("facebook.com")
    ) {
      return "social";
    }

    // Forum/Community
    if (
      lowerDomain.includes("reddit.com") ||
      lowerDomain.includes("stackoverflow.com") ||
      lowerDomain.includes("github.com") ||
      lowerDomain.includes("medium.com")
    ) {
      return "forum_community";
    }

    // Publisher & Media houses
    if (
      lowerDomain.includes("nytimes.com") ||
      lowerDomain.includes("reuters.com") ||
      lowerDomain.includes("techcrunch.com") ||
      lowerDomain.includes("bloomberg.com") ||
      lowerDomain.includes("donya-e-eqtesad.com")
    ) {
      return "publisher_media";
    }

    // Documentation
    if (
      lowerDomain.includes("docs.") ||
      lowerDomain.includes("developer.") ||
      lowerDomain.includes("readme.io")
    ) {
      return "documentation";
    }

    return "third_party";
  }

  /**
   * Deterministic citation quality score calculated fromavailable evidence/signals
   */
  public evaluateCitationQuality(url: string, responseText: string, brand: Brand | null): number {
    let score = 0;

    // 1. URL validity (safe protocol HTTPS check): +35 points
    if (url.startsWith("https://")) {
      score += 35;
    } else if (url.startsWith("http://")) {
      score += 15;
    }

    // 2. Surrounding context relevance (does the prompt text mention target brand context): +35 points
    if (brand) {
      const brandNameLower = brand.name.toLowerCase();
      if (responseText.toLowerCase().includes(brandNameLower)) {
        score += 35;
      }
    } // Unverified or ambiguous Brand context earns no relevance points.

    // 3. Complete URL string structure: +30 points
    try {
      const parsed = new URL(url);
      if (parsed.pathname && parsed.pathname.length > 1) {
        score += 30; // Has deep page path (more complete than home page)
      } else {
        score += 15;
      }
    } catch {
      // Invalid URL
    }

    return Math.min(Math.max(score, 0), 100);
  }

  /**
   * Independently evaluated domain authority scores
   */
  public evaluateCitationAuthority(domain: string, classification: CitationSourceClassification): number {
    // Return explicit deterministic authority baselines
    switch (classification) {
      case "government":
        return 95;
      case "academic_research":
        return 92;
      case "reference_encyclopedia":
        return 88;
      case "publisher_media":
        return 80;
      case "owned":
        return 75; // Target brand authority benchmark
      case "competitor":
        return 70;
      case "forum_community":
        return 65;
      case "social":
        return 50;
      default:
        return 40; // baseline third party domain authority
    }
  }

  /**
   * Exposes structured gap-analysis signals for Task 4.4 Action Engine
   * Detects high-authority competitor-cited domains that never cite our owned brand!
   */
  public async detectCitationGaps(organizationId: string): Promise<Array<{
    domain: string;
    competitorName: string;
    authorityScore: number;
    evidenceSnippet: string;
  }>> {
    const sourcesRes = await this.repo.findSources(organizationId);
    const sources = sourcesRes.data;

    const occurrences = await this.repo.findAllOccurrences(organizationId);

    const gaps: Array<{
      domain: string;
      competitorName: string;
      authorityScore: number;
      evidenceSnippet: string;
    }> = [];

    // Filter competitor-only citation sources
    const competitorSources = sources.filter(s => s.classification === "competitor" && s.authorityScore >= 60);

    for (const compSource of competitorSources) {
      // Check if we also have an owned citation source for this domain (overlap check).
      const hasOwnedOverlap = occurrences.some((occurrence) => {
        const source = sources.find((item) => item.id === occurrence.sourceId);
        return source && source.domain === compSource.domain && source.classification === "owned";
      });
      if (hasOwnedOverlap) continue;

      // A gap must have a real occurrence and a known competitor record; do not
      // invent a competitor identity or an evidence excerpt to fill missing data.
      const competitorOccurrence = occurrences.find((occurrence) => occurrence.sourceId === compSource.id);
      if (!competitorOccurrence) continue;
      const competitor = await this.compRepo.findByDomain(organizationId, compSource.domain);
      if (!competitor) continue;

      gaps.push({
        domain: compSource.domain,
        competitorName: competitor.name,
        authorityScore: compSource.authorityScore,
        evidenceSnippet: competitorOccurrence.excerptText || compSource.canonicalUrl || compSource.domain,
      });
    }

    return gaps;
  }
}
