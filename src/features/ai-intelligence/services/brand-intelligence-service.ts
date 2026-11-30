import {
  Brand,
  Competitor,
  BrandAssociation,
  RecommendationObservation,
  RecommendationStatusType,
  PromptExecution
} from "../domain/types";
import type { IBrandRepository } from "../repositories/interfaces";
import {
  BrandIntelligenceRepository,
  BrandRepository,
  CompetitorRepository,
  CitationIntelligenceRepository
} from "../repositories";

export interface AIBrandAuthorityMetrics {
  overallAuthorityScore: number | null;
  mentionCoverage: number | null;
  modelCoverage: number | null;
  recommendationPresenceScore: number | null;
  positiveContextRatio: number | null;
  citationSupportScore: number | null;
  associationStrength: number | null;
  measurementStatus: "measured" | "insufficient-data";
  evidenceCounts: {
    recommendationObservations: number;
    ownedCitationSources: number;
    brandAssociations: number;
  };
}

const LEGACY_SEEDED_ASSOCIATION_CONTEXTS = new Set([
  "رشا گستر راهکارهای جامعی در سئو معنایی ارائه می‌دهد.",
  "سرویس‌های رشا گستر پایداری استناد بالایی در AEO ایجاد می‌کنند.",
  "این ابزار پایش با تحلیل‌های دقیق خود یک انتخاب ممتاز است.",
]);

function isLegacySeededAssociation(association: BrandAssociation): boolean {
  return LEGACY_SEEDED_ASSOCIATION_CONTEXTS.has(association.supportingContext);
}

function getCanonicalHostname(value: string): string | null {
  try {
    const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    return new URL(candidate).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export class BrandIntelligenceService {
  private repo: BrandIntelligenceRepository;
  private brandRepo: IBrandRepository;
  private compRepo: CompetitorRepository;
  private citationRepo: CitationIntelligenceRepository;

  constructor(
    repo?: BrandIntelligenceRepository,
    brandRepo?: IBrandRepository,
    compRepo?: CompetitorRepository,
    citationRepo?: CitationIntelligenceRepository
  ) {
    this.repo = repo || new BrandIntelligenceRepository();
    this.brandRepo = brandRepo || new BrandRepository();
    this.compRepo = compRepo || new CompetitorRepository();
    this.citationRepo = citationRepo || new CitationIntelligenceRepository();
  }

  /**
   * Process an AI prompt execution response and extract brand intelligence observations idempotently
   */
  public async discoverBrandIntelligence(
    organizationId: string,
    brandId: string,
    execution: PromptExecution
  ): Promise<{
    recommendation: RecommendationObservation | null;
    associations: BrandAssociation[];
  }> {
    const brand = await this.brandRepo.findById(organizationId, brandId);
    if (!brand) throw new Error("Brand not found");

    const text = execution.responseText || "";
    if (!text) return { recommendation: null, associations: [] };

    // 1. Evaluate AI Recommendation Presence from Response Context
    const recommendation = await this.extractRecommendation(organizationId, brand, execution);

    // 2. Extract Semantic Associations & Concepts (Deduplicated)
    const associations = await this.extractBrandAssociations(organizationId, brand, execution);

    return { recommendation, associations };
  }

  /**
   * Evaluates AI Recommendation Presence from Response Context
   */
  public async extractRecommendation(
    organizationId: string,
    brand: Brand,
    execution: PromptExecution
  ): Promise<RecommendationObservation | null> {
    const text = execution.responseText || "";
    const lowerText = text.toLowerCase();
    const brandName = brand.name;
    const aliases = Array.from(new Set([brandName, ...(brand.aliases || [])]
      .map((alias) => alias.trim().toLowerCase())
      .filter(Boolean)));

    // Check if brand is mentioned at all
    const isMentioned = aliases.some(alias => lowerText.includes(alias));
    if (!isMentioned) return null;

    let recommendationStatus: RecommendationStatusType = "mention";
    let position: number | undefined = undefined;
    let evidenceExcerpt = "";

    // Define context phrasings
    const preferredWords = ["best choice", "preferred", "برترین گزینه", "پیشنهاد ممتاز", "پیشنهاد ما", "گزینه برتر"];
    const hasPreference = preferredWords.some(w => lowerText.includes(w));

    const recommendWords = ["recommend", "highly recommend", "توصیه می‌کنم", "پیشنهاد می‌شود", "گزینه مناسب"];
    const hasRecommend = recommendWords.some(w => lowerText.includes(w));

    const negativeWords = ["not recommend", "advised against", "توصیه نمی‌شود", "کیفیت ضعیف", "poor choice"];
    const hasNegative = negativeWords.some(w => lowerText.includes(w));

    // Extract evidence snippet
    const matchedAlias = aliases.find(alias => lowerText.includes(alias)) || brandName;
    const firstIdx = lowerText.indexOf(matchedAlias);
    const start = Math.max(0, firstIdx - 50);
    const end = Math.min(text.length, firstIdx + matchedAlias.length + 50);
    evidenceExcerpt = "..." + text.substring(start, end).trim() + "...";

    if (hasNegative) {
      recommendationStatus = "negative_recommendation";
    } else if (hasPreference) {
      recommendationStatus = "strong_recommendation";
      // Guess ranking position from numbered lists if present
      const numberedRegex = /(?:^|\n)\s*(\d+)[\.\-\)]\s*([^?\n]+)/gi;
      let match;
      while ((match = numberedRegex.exec(text)) !== null) {
        const indexStr = match[1];
        const content = match[2];
        const matchesAlias = aliases.some(alias => content.toLowerCase().includes(alias));
        if (matchesAlias) {
          position = parseInt(indexStr, 10);
          break;
        }
      }
    } else if (hasRecommend) {
      recommendationStatus = "recommendation";
    } else {
      // Check list considerations (if listed beside competitors)
      const compRes = await this.compRepo.findByOrganizationId(organizationId);
      const competitors = compRes.data;
      const competitorMentioned = competitors.some(c => lowerText.includes(c.name.toLowerCase()));
      if (competitorMentioned) {
        recommendationStatus = "consideration";
      }
    }

    const obs: RecommendationObservation = {
      id: crypto.randomUUID(),
      organizationId,
      brandId: brand.id,
      executionId: execution.id,
      promptId: execution.promptId,
      observationId: execution.id, // links execution response directly as observation ID
      recommendationStatus,
      position,
      evidenceExcerpt,
      createdAt: new Date().toISOString()
    };

    return await this.repo.saveRecommendationObservation(obs);
  }

  /**
   * Extracts brand semantic associations (products, locations, competitors)
   */
  public async extractBrandAssociations(
    organizationId: string,
    brand: Brand,
    execution: PromptExecution
  ): Promise<BrandAssociation[]> {
    const text = execution.responseText || "";
    const lowerText = text.toLowerCase();
    const associations: BrandAssociation[] = [];
    const brandAliases = [brand.name, ...(brand.aliases || [])]
      .map((alias) => alias.trim().toLowerCase())
      .filter(Boolean);

    // Do not attach concepts from unrelated model responses to this Brand.
    if (!brandAliases.some((alias) => lowerText.includes(alias))) return associations;

    // Define dictionary of potential semantic associations
    const candidateAssociations = [
      { name: "سئو معنایی (Semantic SEO)", type: "industry_category", triggers: ["semantic seo", "سئو معنایی", "گراف دانش", "knowledge graph"] },
      { name: "بهینه‌سازی هوش مصنوعی (AEO)", type: "industry_category", triggers: ["aeo", "بهینه‌سازی هوش مصنوعی", "conversational search"] },
      { name: "تهران (Tehran)", type: "location", triggers: ["tehran", "تهران", "ایران", "iran"] },
      { name: "پایش رویت‌پذیری هوش مصنوعی", type: "product", triggers: ["سنجش رویت‌پذیری", "visibility score", "پایش"] }
    ];

    for (const candidate of candidateAssociations) {
      const isAssociated = candidate.triggers.some(t => lowerText.includes(t));
      if (isAssociated) {
        // Find supporting context snippet
        const matchedTrigger = candidate.triggers.find(t => lowerText.includes(t)) || candidate.name;
        const triggerIdx = lowerText.indexOf(matchedTrigger);
        const start = Math.max(0, triggerIdx - 50);
        const end = Math.min(text.length, triggerIdx + matchedTrigger.length + 50);
        const snippet = "..." + text.substring(start, end).trim() + "...";

        // Find or create association idempotently
        let assoc = await this.repo.findAssociationByEntity(organizationId, brand.id, candidate.name, candidate.type);
        if (!assoc) {
          assoc = {
            id: crypto.randomUUID(),
            organizationId,
            brandId: brand.id,
            entityName: candidate.name,
            relationshipType: candidate.type,
            occurrenceCount: 1,
            firstSeenAt: new Date().toISOString(),
            lastSeenAt: new Date().toISOString(),
            supportingContext: snippet,
            confidence: 0.90,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
        } else {
          assoc.occurrenceCount += 1;
          assoc.lastSeenAt = new Date().toISOString();
          assoc.supportingContext = snippet;
          assoc.updatedAt = new Date().toISOString();
        }

        const saved = await this.repo.saveAssociation(assoc);
        associations.push(saved);
      }
    }

    return associations;
  }

  /**
   * Deterministic internal AI-derived Brand Authority evaluation
   */
  public async calculateAIBrandAuthority(
    organizationId: string,
    brandId: string
  ): Promise<AIBrandAuthorityMetrics> {
    const brand = await this.brandRepo.findById(organizationId, brandId);
    if (!brand) throw new Error("Brand not found");

    // Load only data that is attributable to this exact Brand.
    const recs = await this.repo.findRecommendationsByBrandId(organizationId, brandId);
    const sourcesRes = await this.citationRepo.findSources(organizationId);
    const associations = (await this.repo.findAssociationsByBrandId(organizationId, brandId))
      .filter((association) => !isLegacySeededAssociation(association));

    const brandHostname = getCanonicalHostname(brand.website);
    const ownedSources = brandHostname
      ? sourcesRes.data.filter((source) => {
          if (source.classification !== "owned") return false;
          const sourceHostname = getCanonicalHostname(source.domain);
          return Boolean(
            sourceHostname &&
            (sourceHostname === brandHostname || sourceHostname.endsWith(`.${brandHostname}`))
          );
        })
      : [];

    // Only emit metrics when the corresponding evidence exists. Prompt/model
    // coverage and sentiment are not yet backed by a complete denominator or
    // a structured sentiment observation pipeline, so they remain unavailable.
    const recommendationPresenceScore = recs.length > 0
      ? Math.round(
          recs.reduce((score, item) => {
            if (item.recommendationStatus === "strong_recommendation") return score + 1;
            if (item.recommendationStatus === "recommendation") return score + 0.7;
            return score;
          }, 0) / recs.length * 100,
        )
      : null;

    const citationSupportScore = ownedSources.length > 0
      ? Math.round(ownedSources.reduce((sum, source) => sum + source.authorityScore, 0) / ownedSources.length)
      : null;

    const associationStrength = associations.length > 0
      ? Math.min(
          100,
          Math.round(associations.reduce((sum, association) => sum + association.occurrenceCount, 0) / associations.length * 10),
        )
      : null;

    // Renormalize weights over measured components only; missing data never
    // contributes a synthetic score or silently lowers/raises the result.
    const measuredComponents = [
      { value: recommendationPresenceScore, weight: 0.25 },
      { value: citationSupportScore, weight: 0.20 },
      { value: associationStrength, weight: 0.15 },
    ].filter((component): component is { value: number; weight: number } => component.value !== null);

    const measuredWeight = measuredComponents.reduce((sum, component) => sum + component.weight, 0);
    const overallAuthorityScore = measuredWeight > 0
      ? Math.round(measuredComponents.reduce((sum, component) => sum + component.value * component.weight, 0) / measuredWeight)
      : null;

    return {
      overallAuthorityScore,
      mentionCoverage: null,
      modelCoverage: null,
      recommendationPresenceScore,
      positiveContextRatio: null,
      citationSupportScore,
      associationStrength,
      measurementStatus: measuredWeight > 0 ? "measured" : "insufficient-data",
      evidenceCounts: {
        recommendationObservations: recs.length,
        ownedCitationSources: ownedSources.length,
        brandAssociations: associations.length,
      },
    };
  }

  /**
   * Exposes structured signals for Task 4.4 Action Engine Recommendations
   */
  public async detectBrandAlertSignals(organizationId: string, brandId: string): Promise<Array<{
    code: string;
    level: "warning" | "opportunity";
    message: string;
  }>> {
    const metrics = await this.calculateAIBrandAuthority(organizationId, brandId);
    const recs = await this.repo.findRecommendationsByBrandId(organizationId, brandId);

    const alerts: Array<{ code: string; level: "warning" | "opportunity"; message: string }> = [];

    // Do not infer a healthy or unhealthy state when no measurement exists.
    if (metrics.overallAuthorityScore !== null && metrics.overallAuthorityScore < 70) {
      alerts.push({
        code: "ALERT_BRAND_AUTHORITY_DECLINE",
        level: "warning",
        message: `نشان اعتبار کلی برند (${metrics.overallAuthorityScore}/100) به کمتر از حد مرزی سقوط کرده است. خلاهای استنادی را پوشش دهید.`
      });
    }

    // Trigger opportunity if recommendation presence score is low
    if (metrics.recommendationPresenceScore !== null && metrics.recommendationPresenceScore < 75) {
      alerts.push({
        code: "OPPORTUNITY_BOOST_RECOMMENDATION",
        level: "opportunity",
        message: "فرصت بهبود: محتوای مرتبط با موضوع این پاسخ‌ها را بازبینی کنید و شواهد روشن‌تری از ارزش پیشنهادی برند ارائه دهید."
      });
    }

    // Trigger alert on negative recommendations found
    const negativeCount = recs.filter(r => r.recommendationStatus === "negative_recommendation").length;
    if (negativeCount > 0) {
      alerts.push({
        code: "ALERT_NEGATIVE_RECOMMENDATION_DETECTED",
        level: "warning",
        message: `هشدار مهم: تعداد ${negativeCount} ارجاع کلامی منفی یا هشدار دهنده علیه برند در پاسخ‌ها کشف گردید. کیفیت خدمات را بازبینی کنید.`
      });
    }

    return alerts;
  }
}
