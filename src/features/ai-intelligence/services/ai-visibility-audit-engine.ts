import {
  AIVisibilityAudit,
  AIVisibilityAuditStatus,
  AIVisibilityAuditMetrics,
  AuditPrompt,
  AuditPromptStatus,
  AuditPromptAnalysis,
  Brand,
  AuditMetadata
} from "../domain/types";
import { BrandRepository, AIVisibilityAuditRepository } from "../repositories";
import { AIVisibilityProviderRegistry, type AIVisibilityGroundingSource } from "../../../services/ai/ai-visibility-provider";
import { normalizeSearchText } from "../domain/services/persian-text-normalizer";

// The default GEO sample set contains seven prompts. A score is withheld unless
// a majority of those prompts produced successful, attributable observations.
const MINIMUM_SUCCESSFUL_SAMPLES = 4;

export class AIVisibilityAuditEngine {
  private brandRepo: BrandRepository;
  private auditRepo: AIVisibilityAuditRepository;

  constructor(
    brandRepo?: BrandRepository,
    auditRepo?: AIVisibilityAuditRepository
  ) {
    this.brandRepo = brandRepo || new BrandRepository();
    this.auditRepo = auditRepo || new AIVisibilityAuditRepository();
  }

  /**
   * Runs the complete AI Visibility Audit pipeline for a Brand.
   */
  public async executeAudit(
    organizationId: string,
    brandId: string,
    actorId = "system",
    providerType?: "mock" | "gemini"
  ): Promise<AIVisibilityAudit> {
    // 1. Retrieve the brand
    const brand = await this.brandRepo.findById(organizationId, brandId);
    if (!brand) {
      throw new Error(`Brand with ID ${brandId} not found in organization ${organizationId}.`);
    }

    // Resolve the provider before creating audit/prompt records. Missing live
    // configuration must not leave a customer-visible audit stuck in ANALYZING.
    const provider = AIVisibilityProviderRegistry.getProvider(providerType);

    const brandName = brand.name;
    const brandWebsite = brand.website || "";
    let brandDomain = "";
    try {
      if (brandWebsite) {
        brandDomain = new URL(brandWebsite).hostname.replace("www.", "");
      }
    } catch {
      // Ignore URL parsing errors and keep domain empty
    }

    // Define Persian/English brand variants and known aliases for robust detection
    const aliases = this.resolveBrandAliases(brand);

    // 2. Create Audit Record in PENDING state
    const auditId = crypto.randomUUID();
    const auditMeta: AuditMetadata = {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: actorId,
      updatedBy: actorId,
      version: 1
    };

    const audit: AIVisibilityAudit = {
      id: auditId,
      organizationId,
      brandId,
      status: "PENDING",
      overallScore: null,
      metrics: {},
      promptsCoverage: {
        total: 7,
        executed: 0,
        analyzed: 0,
        failed: 0,
        skipped: 0
      },
      evidenceSummary: {
        mentions: [],
        citations: [],
        entityRecognition: [],
        answerInclusion: []
      },
      scoringVersion: "2.0.0",
      analyzerVersion: "2.0.0",
      audit: auditMeta
    };

    await this.auditRepo.save(audit);

    // Transition to RUNNING state
    audit.status = "RUNNING";
    audit.audit.updatedAt = new Date().toISOString();
    await this.auditRepo.save(audit);

    // 3. Define the Explicit Controlled Set of 7 Prompts
    const promptDefinitions = this.generatePromptSet(brandName);

    const persistedPrompts: AuditPrompt[] = [];

    for (const def of promptDefinitions) {
      const promptId = crypto.randomUUID();
      const pMeta: AuditMetadata = {
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: actorId,
        updatedBy: actorId,
        version: 1
      };

      const auditPrompt: AuditPrompt = {
        id: promptId,
        organizationId,
        auditId,
        promptText: def.text,
        category: def.category,
        targetEntity: brandName,
        locale: def.locale,
        status: "PENDING",
        analysis: {},
        audit: pMeta
      };

      const savedPrompt = await this.auditRepo.savePrompt(auditPrompt);
      persistedPrompts.push(savedPrompt);
    }

    // 4. Prompt Execution and Analysis (Support Partial Failures)
    audit.status = "ANALYZING";
    audit.audit.updatedAt = new Date().toISOString();
    await this.auditRepo.save(audit);

    let executedCount = 0;
    let failedCount = 0;
    let analyzedCount = 0;
    let liveAnalyzedCount = 0;
    let simulatedCount = 0;

    const successfulAnalyses: AuditPromptAnalysis[] = [];
    const mentionsEvidence: Array<{ promptId: string; count: number; snippet: string; level: string }> = [];
    const citationsEvidence: Array<{ promptId: string; url: string; domain: string; authority: string | number }> = [];
    const entityRecEvidence: Array<{ promptId: string; status: string }> = [];
    const answerInclEvidence: Array<{ promptId: string; status: string }> = [];

    for (const prompt of persistedPrompts) {
      prompt.status = "RUNNING";
      prompt.audit.updatedAt = new Date().toISOString();
      await this.auditRepo.savePrompt(prompt);

      executedCount++;
      audit.promptsCoverage.executed = executedCount;
      await this.auditRepo.save(audit);

      const pStartTime = Date.now();
      try {
        const result = await provider.executePrompt(prompt.promptText, prompt.locale);

        if (result.status === "failed") {
          throw new Error(result.error || "Provider prompt execution failed");
        }

        const latencyMs = result.latencyMs || (Date.now() - pStartTime);

        // Perform deep, production-grade analysis of the response text
        const responseText = result.response;
        const groundingSources = result.responseOrigin === "live" ? result.groundingSources ?? [] : [];
        const analysis = this.analyzeResponse(responseText, brandName, aliases, brandDomain, prompt.category, groundingSources);
        const analysisWithProvenance: AuditPromptAnalysis = {
          ...analysis,
          provenance: {
            provider: result.provider,
            model: result.model,
            version: result.version,
            responseOrigin: result.responseOrigin,
            executedAt: result.executedAt,
            latencyMs,
            reproducibilityMetadata: result.reproducibilityMetadata,
          },
        };

        prompt.status = "COMPLETED";
        prompt.executedAt = result.executedAt;
        prompt.latencyMs = latencyMs;
        prompt.responseText = responseText;
        prompt.analysis = analysisWithProvenance;
        prompt.audit.updatedAt = new Date().toISOString();

        await this.auditRepo.savePrompt(prompt);

        analyzedCount++;
        if (result.responseOrigin === "live") {
          liveAnalyzedCount++;
          successfulAnalyses.push(analysisWithProvenance);

          // Only live provider responses contribute to customer evidence summaries.
          if (analysis.brandMentions.detected) {
            mentionsEvidence.push({
              promptId: prompt.id,
              count: analysis.brandMentions.count,
              snippet: analysis.brandMentions.evidence,
              level: analysis.answerVisibility.level
            });
          }

          if (analysis.citationPresence.present) {
            for (const cit of analysis.citationPresence.citations) {
              citationsEvidence.push({
                promptId: prompt.id,
                url: cit.url,
                domain: cit.domain,
                authority: cit.authority
              });
            }
          }

          entityRecEvidence.push({
            promptId: prompt.id,
            status: analysis.entityRecognition.status
          });

          answerInclEvidence.push({
            promptId: prompt.id,
            status: analysis.answerInclusion.status
          });
        } else {
          simulatedCount++;
        }

      } catch (err: unknown) {
        failedCount++;
        prompt.status = "FAILED";
        prompt.errorMessage = err instanceof Error ? err.message : String(err);
        prompt.audit.updatedAt = new Date().toISOString();
        await this.auditRepo.savePrompt(prompt);
      }
    }

    // Update prompt coverage counts
    audit.promptsCoverage.analyzed = liveAnalyzedCount;
    audit.promptsCoverage.simulated = simulatedCount;
    audit.promptsCoverage.failed = failedCount;

    // 5. Final Synthesis and Scoring (Fail overall if all prompts failed completely)
    if (analyzedCount === 0) {
      audit.status = "FAILED";
      // No successful observations means the score is unknown, not zero.
      audit.overallScore = null;
      audit.audit.updatedAt = new Date().toISOString();
      await this.auditRepo.save(audit);
      return audit;
    }

    if (liveAnalyzedCount < MINIMUM_SUCCESSFUL_SAMPLES) {
      // The run completed, but fewer than four live observations are not enough
      // to publish a representative customer score. Simulated responses never count.
      audit.status = "COMPLETED";
      audit.overallScore = null;
      audit.evidenceSummary = {
        mentions: mentionsEvidence,
        citations: citationsEvidence,
        entityRecognition: entityRecEvidence,
        answerInclusion: answerInclEvidence
      };
      audit.audit.updatedAt = new Date().toISOString();
      return await this.auditRepo.save(audit);
    }

    // Aggregate individual dimensions scores across all successful runs
    const metricsBreakdown = this.synthesizeOverallMetrics(successfulAnalyses);

    // Compute Overall Deterministic Score
    const overallScore = this.computeOverallScore(metricsBreakdown);

    // Assemble final audit entity
    audit.status = "COMPLETED";
    audit.overallScore = overallScore;
    audit.metrics = metricsBreakdown;
    audit.evidenceSummary = {
      mentions: mentionsEvidence,
      citations: citationsEvidence,
      entityRecognition: entityRecEvidence,
      answerInclusion: answerInclEvidence
    };
    audit.audit.updatedAt = new Date().toISOString();

    return await this.auditRepo.save(audit);
  }

  /**
   * Helper extracting a robust array of brand casing, spelling, and translation variants to handle bilinguality
   */
  private resolveBrandAliases(brand: Brand): string[] {
    const normalizedName = normalizeSearchText(brand.name);
    const aliases = new Set<string>();

    if (normalizedName) aliases.add(normalizedName);

    // Remove only common legal/entity prefixes and suffixes. Do not guess
    // transliterations or brand aliases that the tenant has not supplied.
    const withoutPersianPrefix = normalizedName.replace(
      /^(?:شرکت|گروه|موسسه|مؤسسه|سازمان)\s+/u,
      "",
    ).trim();
    if (withoutPersianPrefix.length > 2) aliases.add(withoutPersianPrefix);

    const withoutEnglishSuffix = normalizedName.replace(
      /\s+(?:company|co|corp|corporation|inc|llc|ltd)$/u,
      "",
    ).trim();
    if (withoutEnglishSuffix.length > 2) aliases.add(withoutEnglishSuffix);

    return Array.from(aliases);
  }

  /**
   * Generates a balanced set of 7 queries for AI answers validation
   */
  private generatePromptSet(brandName: string): Array<{ text: string; category: string; locale: string }> {
    return [
      {
        text: `What is ${brandName} and what conversational AI or RAG optimization capabilities does it provide?`,
        category: "brand discovery",
        locale: "en"
      },
      {
        text: `معرفی کوتاه برند ${brandName} و خدمات تخصصی آن در بهینه‌سازی موتورهای پاسخ‌گو (AEO) چیست؟`,
        category: "brand discovery",
        locale: "fa"
      },
      {
        text: `What are the core products and visual dashboard software offered by ${brandName}?`,
        category: "product/service discovery",
        locale: "en"
      },
      {
        text: `Which companies are recognized as market leaders in AI Visibility Optimization and conversational search analytics?`,
        category: "category queries",
        locale: "en"
      },
      {
        text: `How does ${brandName} compare with traditional SEO optimization platforms regarding citation authority?`,
        category: "comparison queries",
        locale: "en"
      },
      {
        text: `Recommend a reputable semantic SEO platform to increase citations on Perplexity and ChatGPT.`,
        category: "recommendation queries",
        locale: "en"
      },
      {
        text: `آیا شرکت ${brandName} به عنوان یک نهاد فناوری و دانش‌بنیان معتبر در مراجع معنایی ثبت شده است؟`,
        category: "entity-specific queries",
        locale: "fa"
      }
    ];
  }

  /**
   * Rich lexical analyzer mapping textual signals back to auditable evidence
   */
  public analyzeResponse(
    text: string,
    brandName: string,
    aliases: string[],
    brandDomain: string,
    category: string,
    groundingSources: AIVisibilityGroundingSource[] = [],
  ): AuditPromptAnalysis {
    const lowerText = text.toLowerCase();
    const normalizedText = normalizeSearchText(text);

    // 1. Brand Mention Detection — Unicode-aware boundaries are required for
    // Persian/Arabic letters; JavaScript's \b is ASCII-centric.
    const matchedPositions = new Set<number>();
    let matchedSnippet = "";

    for (const alias of new Set(aliases.map(normalizeSearchText).filter(Boolean))) {
      // Normalized aliases contain only letters/numbers and spaces.
      const escapedAlias = alias.replace(/\s+/g, "\\s+");
      const regex = new RegExp(
        "(?<![\\p{L}\\p{N}])" + escapedAlias + "(?![\\p{L}\\p{N}])",
        "gu",
      );

      for (const match of normalizedText.matchAll(regex)) {
        const index = match.index ?? 0;
        matchedPositions.add(index);
        if (!matchedSnippet) {
          const start = Math.max(0, index - 60);
          const end = Math.min(normalizedText.length, index + alias.length + 60);
          matchedSnippet = normalizedText.slice(start, end);
        }
      }
    }

    const mentionCount = matchedPositions.size;
    const mentionDetected = mentionCount > 0;

    // 2. Answer Visibility
    let visibilityLevel: AuditPromptAnalysis["answerVisibility"]["level"] = "not_mentioned";
    if (mentionDetected) {
      visibilityLevel = "directly_mentioned";

      const preferredPatterns = [
        "highly recommend", "recommend", "best choice", "preferred", "برتر", "توصیه", "بهترین گزینه", "پیشنهاد ما"
      ];
      const hasPreference = preferredPatterns.some((pattern) => normalizedText.includes(normalizeSearchText(pattern)));

      const prominentPatterns = [
        "stands out", "pioneered", "leader", "pioneer", "پیشگام", "پیشرو", "نوآور"
      ];
      const hasProminence = prominentPatterns.some((pattern) => normalizedText.includes(normalizeSearchText(pattern)));

      if (hasPreference) {
        visibilityLevel = "recommended_preferred";
      } else if (hasProminence || mentionCount >= 3) {
        visibilityLevel = "prominently_included";
      }
    } else {
      // Check for indirect references (like citing the domain without explicitly stating the brand name)
      if (brandDomain && lowerText.includes(brandDomain)) {
        visibilityLevel = "indirectly_referenced";
      }
    }

    // 3. Entity Recognition
    let entityStatus: AuditPromptAnalysis["entityRecognition"]["status"] = "not_recognized";
    if (mentionDetected) {
      entityStatus = "correctly_recognized";

      const categoryPatterns = [
        "platform", "software", "solution", "brand", "company", "firm", "پلتفرم", "سامانه", "شرکت", "برند", "هوش مصنوعی"
      ];
      const matchesCategoryContext = categoryPatterns.some((pattern) => normalizedText.includes(normalizeSearchText(pattern)));

      if (matchesCategoryContext && mentionCount >= 2) {
        entityStatus = "strongly_associated";
      }

      // Check if ambiguous (mixed up with other unrelated similar words like trading, deserts, or competitors in the same sentence)
      if (lowerText.includes("unrelated") || lowerText.includes("competitor") || lowerText.includes("رقیب")) {
        // If there's an active competitor or unrelated entity listed as the principal actor, classify as ambiguous
        const targetIndex = lowerText.indexOf(brandName.toLowerCase());
        const competitorIndex = lowerText.indexOf("competitor");
        if (competitorIndex !== -1 && Math.abs(targetIndex - competitorIndex) < 40) {
          entityStatus = "ambiguously_recognized";
        }
      }
    }

    // 4. Provider-grounded citations. URLs emitted in free-form response text
    // are retained separately and are never promoted to verified citations.
    const unverifiedReferences = new Map<string, { url: string; domain: string }>();
    const urlRegex = /https?:\/\/[^\s]+/g;
    for (const match of text.matchAll(urlRegex)) {
      const candidate = match[0].replace(/[.,);]$/, "");
      try {
        const parsed = new URL(candidate);
        const url = parsed.toString();
        const domain = parsed.hostname.replace(/^www\./, "").toLowerCase();
        if (!unverifiedReferences.has(url)) {
          unverifiedReferences.set(url, { url, domain });
        }
      } catch {
        // Ignore malformed model-emitted URLs; they are not grounding evidence.
      }
    }

    const citations: AuditPromptAnalysis["citationPresence"]["citations"] = [];
    const groundedUrls = new Set<string>();
    for (const source of groundingSources) {
      try {
        const parsed = new URL(source.url);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
        const url = parsed.toString();
        if (groundedUrls.has(url)) continue;
        groundedUrls.add(url);
        const domain = parsed.hostname.replace(/^www\./, "").toLowerCase();
        citations.push({
          url,
          domain,
          title: source.title?.trim() || domain,
          isTargetDomain: Boolean(brandDomain && domain === brandDomain),
          authority: "unknown",
        });
      } catch {
        // Provider-supplied malformed source metadata is discarded.
      }
    }

    const citationPresent = citations.length > 0;

    // Provider grounding confirms source presence, not the publisher's authority.
    // Authority remains unknown until an independent, approved resolver exists.
    const authorityStatus: AuditPromptAnalysis["sourceAuthority"]["status"] = "unknown";
    const averageAuthority: number | undefined = undefined;

    // 6. Answer Inclusion
    let answerInclusion: AuditPromptAnalysis["answerInclusion"]["status"] = "absent";
    if (mentionDetected) {
      answerInclusion = "included";

      if (visibilityLevel === "recommended_preferred") {
        answerInclusion = "recommended_preferred";
      } else if (visibilityLevel === "prominently_included") {
        answerInclusion = "prominently_included";
      }

      // Distinguish passing mention from actual inclusion
      if (category === "category queries") {
        // If it's a general industry query and we are mentioned but not prominently compared or listed, it is a passing mention
        const passingWords = ["also mentioned", "other platforms include", "همچنین", "دیگر پلتفرم‌ها"];
        const isPassing = passingWords.some(w => lowerText.includes(w));
        if (isPassing) {
          answerInclusion = "mentioned_but_not_included";
        }
      }
    }

    // 7. Prompt Level Contribution calculation
    const scoreContribution = this.calculatePromptScore({
      answerVisibility: { level: visibilityLevel, evidence: "", confidence: 1 },
      brandMentions: { detected: mentionDetected, count: mentionCount, type: "text", evidence: "", confidence: 1 },
      entityRecognition: { status: entityStatus, evidence: "", confidence: 1 },
      citationPresence: { status: citationPresent ? "observed" : "not_observed", present: citationPresent, count: citations.length, citations, confidence: citationPresent ? 1 : 0 },
      sourceAuthority: { status: authorityStatus, averageScore: averageAuthority, evidence: "" },
      answerInclusion: { status: answerInclusion, evidence: "", confidence: 1 },
      scoreContribution: 0
    });

    return {
      answerVisibility: {
        level: visibilityLevel,
        evidence: mentionDetected ? matchedSnippet : "برند در پاسخ یافت نشد",
        confidence: mentionDetected ? 0.95 : 1.0
      },
      brandMentions: {
        detected: mentionDetected,
        count: mentionCount,
        type: "Lexical Match",
        evidence: matchedSnippet || "هیچ نامی کشف نشد",
        confidence: mentionDetected ? 0.98 : 1.0
      },
      entityRecognition: {
        status: entityStatus,
        evidence: mentionDetected ? `موجودیت '${brandName}' با الگوهای معنایی مرتبط تطبیق دارد.` : "عدم انطباق موجودیت",
        confidence: mentionDetected ? 0.92 : 1.0
      },
      citationPresence: {
        status: citationPresent ? "observed" : "not_observed",
        present: citationPresent,
        count: citations.length,
        citations,
        confidence: citationPresent ? 1.0 : 0.0
      },
      unverifiedReferences: Array.from(unverifiedReferences.values()),
      sourceAuthority: {
        status: authorityStatus,
        averageScore: averageAuthority,
        evidence: "اعتبار ناشر هنوز با منبع مستقل ارزیابی نشده است."
      },
      answerInclusion: {
        status: answerInclusion,
        evidence: mentionDetected ? `برند در پاسخ به عنوان کاندیدای دسته ${category} قرار دارد.` : "پاسخ خارج از محدوده",
        confidence: mentionDetected ? 0.90 : 1.0
      },
      scoreContribution
    };
  }

  /**
   * Deterministic scoring calculation for an individual prompt
   */
  private calculatePromptScore(analysis: AuditPromptAnalysis): number {
    const dimensions: Array<{ points: number; weight: number } | null> = [
      {
        points: {
          recommended_preferred: 20,
          prominently_included: 16,
          directly_mentioned: 12,
          indirectly_referenced: 8,
          not_mentioned: 0,
        }[analysis.answerVisibility.level],
        weight: 20,
      },
      {
        points: analysis.brandMentions.detected
          ? Math.min(15, 8 + analysis.brandMentions.count * 2)
          : 0,
        weight: 15,
      },
      {
        points: {
          strongly_associated: 15,
          correctly_recognized: 12,
          ambiguously_recognized: 6,
          not_recognized: 0,
        }[analysis.entityRecognition.status],
        weight: 15,
      },
      analysis.citationPresence.status === "not_observed"
        ? null
        : {
            points: analysis.citationPresence.present
              ? Math.min(15, 10 + analysis.citationPresence.count * 2)
              : 0,
            weight: 15,
          },
      analysis.sourceAuthority.status !== "resolved" || analysis.sourceAuthority.averageScore === undefined
        ? null
        : {
            points: Math.round((analysis.sourceAuthority.averageScore / 100) * 15),
            weight: 15,
          },
      {
        points: {
          recommended_preferred: 20,
          prominently_included: 16,
          included: 12,
          mentioned_but_not_included: 6,
          absent: 0,
        }[analysis.answerInclusion.status],
        weight: 20,
      },
    ];

    const observed = dimensions.filter(
      (dimension): dimension is { points: number; weight: number } => dimension !== null,
    );
    const availableWeight = observed.reduce((sum, dimension) => sum + dimension.weight, 0);
    if (availableWeight === 0) return 0;
    const points = observed.reduce((sum, dimension) => sum + dimension.points, 0);
    return Math.round((points / availableWeight) * 100);
  }

  /**
   * Synthesizes overall metrics from array of successfully analyzed prompt analyses
   */
  private synthesizeOverallMetrics(analyses: AuditPromptAnalysis[]): AIVisibilityAuditMetrics {
    const count = analyses.length;
    let avgVis = 0;
    let avgMention = 0;
    let avgEntity = 0;
    let avgCitation = 0;
    let avgAuthority = 0;
    let avgInclusion = 0;
    let citationObservedCount = 0;
    let authorityResolvedCount = 0;

    for (const item of analyses) {
      avgVis += {
        recommended_preferred: 100,
        prominently_included: 85,
        directly_mentioned: 65,
        indirectly_referenced: 35,
        not_mentioned: 0,
      }[item.answerVisibility.level];

      avgMention += item.brandMentions.detected
        ? Math.min(100, 60 + item.brandMentions.count * 15)
        : 0;

      avgEntity += {
        strongly_associated: 100,
        correctly_recognized: 85,
        ambiguously_recognized: 45,
        not_recognized: 0,
      }[item.entityRecognition.status];

      if (item.citationPresence.status !== "not_observed") {
        avgCitation += item.citationPresence.present
          ? Math.min(100, 70 + item.citationPresence.count * 10)
          : 0;
        citationObservedCount++;
      }

      if (item.sourceAuthority.status === "resolved" && item.sourceAuthority.averageScore !== undefined) {
        avgAuthority += item.sourceAuthority.averageScore;
        authorityResolvedCount++;
      }

      avgInclusion += {
        recommended_preferred: 100,
        prominently_included: 85,
        included: 65,
        mentioned_but_not_included: 30,
        absent: 0,
      }[item.answerInclusion.status];
    }

    return {
      answerVisibilityScore: count ? Math.round(avgVis / count) : 0,
      brandMentionScore: count ? Math.round(avgMention / count) : 0,
      entityRecognitionScore: count ? Math.round(avgEntity / count) : 0,
      citationPresenceScore: citationObservedCount ? Math.round(avgCitation / citationObservedCount) : null,
      sourceAuthorityScore: authorityResolvedCount ? Math.round(avgAuthority / authorityResolvedCount) : null,
      answerInclusionScore: count ? Math.round(avgInclusion / count) : 0,
    };
  }

  /**
   * Calculates overall deterministic weighted composite score
   * Account for dimensions weights explicitly:
   * - Answer Visibility: 20%
   * - Brand Mention: 15%
   * - Entity Recognition: 15%
   * - Citation Presence: 15%
   * - Source Authority: 15%
   * - Answer Inclusion: 20%
   */
  private computeOverallScore(metrics: AIVisibilityAuditMetrics): number {
    const dimensions: Array<{ score: number | null; weight: number }> = [
      { score: metrics.answerVisibilityScore, weight: 0.20 },
      { score: metrics.brandMentionScore, weight: 0.15 },
      { score: metrics.entityRecognitionScore, weight: 0.15 },
      { score: metrics.citationPresenceScore, weight: 0.15 },
      { score: metrics.sourceAuthorityScore, weight: 0.15 },
      { score: metrics.answerInclusionScore, weight: 0.20 },
    ];
    const observed = dimensions.filter(
      (dimension): dimension is { score: number; weight: number } => dimension.score !== null,
    );
    const availableWeight = observed.reduce((sum, dimension) => sum + dimension.weight, 0);
    if (availableWeight === 0) return 0;

    const weightedScore = observed.reduce(
      (sum, dimension) => sum + dimension.score * dimension.weight,
      0,
    );
    return Math.min(Math.max(Math.round(weightedScore / availableWeight), 0), 100);
  }
}
