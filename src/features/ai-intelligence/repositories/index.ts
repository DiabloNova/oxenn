/**
 * Phase 7C.1 — AI Visibility Intelligence Engine
 * Enterprise InMemory Database and Repository Adapters
 */

import { TenantContextManager, TenantContextViolationException } from "../../../core/database/tenant-context";
import { PostgresClient } from "../../admin/infrastructure/persistence/postgres";
import {
  Organization,
  SubscriptionPlan,
  Brand,
  Entity,
  EntityRelationship,
  BrandEntityAssociation,
  AIEngine,
  Prompt,
  AIObservation,
  BrandMention,
  Citation,
  VisibilityScore,
  Recommendation,
  AuditMetadata,
  RelationshipType,
  Website,
  Page,
  Keyword,
  Topic,
  Competitor,
  CompetitorChange,
  CompetitiveSeoFinding,
  HistoricalMetric,
  DiagnosticFinding,
  DiagnosticFindingRelationship,
  FindingRelationshipType,
  AIVisibilityAudit,
  AuditPrompt,
  AIVisibilityAuditStatus,
  AuditPromptStatus,
  PromptCategory,
  PromptDefinition,
  PromptSchedule,
  PromptExecution,
  PositionObservation,
  CitationSource,
  CitationOccurrence,
  BrandAssociation,
  RecommendationObservation,
  AeoAnalysis,
  AeoAnalysisWithPage,
  FaqOpportunity,
  KgAlignment
} from "../domain/types";
import {
  IOrganizationRepository,
  IBrandRepository,
  IEntityRepository,
  IBrandEntityAssociationRepository,
  IAIEngineRepository,
  IPromptRepository,
  IObservationRepository,
  IVisibilityScoreRepository,
  IRecommendationRepository,
  QueryParams,
  PaginatedResult,
  IWebsiteRepository,
  IPageRepository,
  IKeywordRepository,
  ITopicRepository,
  ICompetitorRepository,
  ICompetitiveSeoFindingRepository,
  IHistoricalMetricRepository,
  IDiagnosticFindingRepository,
  IAIVisibilityAuditRepository,
  IPromptIntelligenceRepository,
  ICitationIntelligenceRepository,
  IBrandIntelligenceRepository,
  IAeoContentIntelligenceRepository
} from "./interfaces";

function compareAnalysisRecency(
  left: AeoAnalysisWithPage,
  right: AeoAnalysisWithPage,
): number {
  return (
    new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime() ||
    new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime() ||
    right.id.localeCompare(left.id)
  );
}

function parseJsonRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function mapAuditRow(row: Record<string, unknown>): AuditMetadata {
  return {
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    createdBy: row.created_by as string,
    updatedBy: row.updated_by as string,
    deletedAt: (row.deleted_at as string) || undefined,
    version: Number(row.version ?? 1)
  };
}

function mapEntityRow(row: Record<string, unknown>): Entity {
  const properties = parseJsonRecord(row.properties);
  const confidenceRaw = parseJsonRecord(properties.confidence);
  const confidenceScore = typeof confidenceRaw.score === "number" ? confidenceRaw.score : 0.5;
  const confidenceRating = confidenceRaw.rating === "high" || confidenceRaw.rating === "medium" || confidenceRaw.rating === "low"
    ? confidenceRaw.rating
    : confidenceScore >= 0.8 ? "high" : confidenceScore >= 0.5 ? "medium" : "low";

  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    name: row.name as string,
    type: row.entity_type as string,
    wikidataId: typeof properties.wikidataId === "string" ? properties.wikidataId : undefined,
    wikipediaUrl: typeof properties.wikipediaUrl === "string" ? properties.wikipediaUrl : undefined,
    aliases: Array.isArray(properties.aliases) ? properties.aliases as string[] : undefined,
    description: (row.description as string) || undefined,
    provenance: parseJsonRecord(properties.provenance),
    authorityScore: typeof properties.authorityScore === "number" ? properties.authorityScore : undefined,
    completenessScore: typeof properties.completenessScore === "number" ? properties.completenessScore : undefined,
    status: typeof properties.status === "string" ? properties.status : undefined,
    confidence: { score: confidenceScore, rating: confidenceRating },
    properties,
    audit: mapAuditRow(row)
  };
}

function mapEntityRelationshipRow(row: Record<string, unknown>): EntityRelationship {
  const properties = parseJsonRecord(row.properties);
  const confidenceRaw = parseJsonRecord(properties.confidence);
  const confidenceScore = typeof confidenceRaw.score === "number" ? confidenceRaw.score : 0.5;
  const confidenceRating = confidenceRaw.rating === "high" || confidenceRaw.rating === "medium" || confidenceRaw.rating === "low"
    ? confidenceRaw.rating
    : confidenceScore >= 0.8 ? "high" : confidenceScore >= 0.5 ? "medium" : "low";

  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    sourceEntityId: row.source_entity_id as string,
    targetEntityId: row.target_entity_id as string,
    relationshipType: row.relationship_type as RelationshipType,
    weight: Number(row.weight ?? 1),
    confidence: { score: confidenceScore, rating: confidenceRating },
    direction: typeof properties.direction === "string" ? properties.direction : "directed",
    provenance: parseJsonRecord(properties.provenance),
    metadata: parseJsonRecord(properties.metadata),
    properties,
    audit: mapAuditRow(row)
  };
}

function mapBrandEntityAssociationRow(row: Record<string, unknown>): BrandEntityAssociation {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    brandId: row.brand_id as string,
    entityId: row.entity_id as string,
    relationshipType: row.relationship_type as RelationshipType,
    weight: Number(row.weight ?? 1),
    properties: parseJsonRecord(row.properties),
    audit: mapAuditRow(row)
  };
}

function mapBrandRow(row: Record<string, unknown>): Brand {
  const properties = parseJsonRecord(row.properties);
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    name: row.name as string,
    website: typeof properties.website === "string" ? properties.website : "https://" + String(row.canonical_domain),
    description: typeof properties.description === "string" ? properties.description : undefined,
    country: typeof properties.country === "string" ? properties.country : undefined,
    industry: typeof row.industry === "string" ? row.industry : undefined,
    aliases: Array.isArray(row.aliases) ? row.aliases as string[] : [],
    targetMarkets: Array.isArray(row.target_markets) ? row.target_markets as string[] : [],
    properties,
    audit: mapAuditRow(row)
  };
}

function createMockAudit(createdBy = "system"): AuditMetadata {
  return {
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy,
    updatedBy: createdBy,
    version: 1
  };
}

function enforceTenantContext(organizationId: string): void {
  if (TenantContextManager.isSystemMode()) {
    return;
  }
  const activeTenantId = TenantContextManager.getRequiredTenantId();
  if (activeTenantId !== organizationId) {
    throw new TenantContextViolationException(
      `Tenant Context Violation: Access Denied. Cross-tenant operation blocked. Target organization ${organizationId} does not match active tenant ${activeTenantId}.`
    );
  }
}

class InMemoryDatabase {
  public organizations: Map<string, Organization> = new Map();
  public brands: Map<string, Brand> = new Map();
  public entities: Map<string, Entity> = new Map();
  public relationships: EntityRelationship[] = [];
  public brandEntityAssociations: BrandEntityAssociation[] = [];
  public engines: Map<string, AIEngine> = new Map();
  public prompts: Map<string, Prompt> = new Map();
  public observations: Map<string, AIObservation> = new Map();
  public mentions: Map<string, BrandMention> = new Map();
  public citations: Map<string, Citation> = new Map();
  public visibilityScores: Map<string, VisibilityScore> = new Map();
  public recommendations: Map<string, Recommendation> = new Map();
  public aiVisibilityAudits: Map<string, AIVisibilityAudit> = new Map();
  public auditPrompts: Map<string, AuditPrompt> = new Map();
  public promptDefinitions: Map<string, PromptDefinition> = new Map();
  public promptSchedules: Map<string, PromptSchedule> = new Map();
  public positionObservations: Map<string, PositionObservation> = new Map();
  public citationSources: Map<string, CitationSource> = new Map();
  public citationOccurrences: Map<string, CitationOccurrence> = new Map();
  public brandAssociations: Map<string, BrandAssociation> = new Map();
  public recommendationObservations: Map<string, RecommendationObservation> = new Map();
  public aeoAnalyses: Map<string, AeoAnalysis> = new Map();
  public faqOpportunities: Map<string, FaqOpportunity> = new Map();
  public kgAlignments: Map<string, KgAlignment> = new Map();

  // Unified Intelligence Data Model stores
  public websites: Map<string, Website> = new Map();
  public pages: Map<string, Page> = new Map();
  public keywords: Map<string, Keyword> = new Map();
  public topics: Map<string, Topic> = new Map();
  public competitors: Map<string, Competitor> = new Map();
  public competitorChanges: Map<string, CompetitorChange> = new Map();
  public competitiveSeoFindings: Map<string, CompetitiveSeoFinding> = new Map();
  public historicalMetrics: Map<string, HistoricalMetric> = new Map();
  public diagnosticFindings: Map<string, DiagnosticFinding> = new Map();
  public diagnosticFindingRelationships: DiagnosticFindingRelationship[] = [];

  // Join table models (Many-to-Many associations)
  public pagesKeywords: Array<{ organizationId: string, pageId: string, keywordId: string }> = [];
  public pagesTopics: Array<{ organizationId: string, pageId: string, topicId: string }> = [];
  public pagesEntities: Array<{ organizationId: string, pageId: string, entityId: string }> = [];
  public keywordsTopics: Array<{ organizationId: string, keywordId: string, topicId: string }> = [];
  public topicsEntities: Array<{ organizationId: string, topicId: string, entityId: string }> = [];

  constructor() {
    this.seed();
  }

  private seed() {
    // 1. Seed Organization
    const orgId = "org-enterprise-01";
    this.organizations.set(orgId, {
      id: orgId,
      name: "Acme Enterprise Corp",
      slug: "acme-corp",
      plan: "enterprise",
      audit: createMockAudit()
    });

    // 2. Seed Brand
    const brandId = "brand-acme-01";
    this.brands.set(brandId, {
      id: brandId,
      organizationId: orgId,
      name: "Acme SaaS",
      description: "Leading AI-driven Brand Intelligence & GEO Optimization SaaS",
      website: "https://acme-saas.io",
      industry: "Technology & software",
      country: "Global",
      audit: createMockAudit()
    });

    // 3. Seed AI Engines
    const engineIds = {
      chatgpt: "engine-chatgpt",
      claude: "engine-claude",
      gemini: "engine-gemini",
      perplexity: "engine-perplexity"
    };

    this.engines.set(engineIds.chatgpt, {
      id: engineIds.chatgpt,
      name: "ChatGPT",
      provider: "OpenAI",
      version: "GPT-4o",
      capabilities: ["RAG", "web_search", "code_interpreter"],
      isActive: true,
      audit: createMockAudit()
    });

    this.engines.set(engineIds.claude, {
      id: engineIds.claude,
      name: "Claude",
      provider: "Anthropic",
      version: "Claude 3.5 Sonnet",
      capabilities: ["RAG", "complex_reasoning", "multimodal"],
      isActive: true,
      audit: createMockAudit()
    });

    this.engines.set(engineIds.gemini, {
      id: engineIds.gemini,
      name: "Gemini",
      provider: "Google",
      version: "Gemini 1.5 Pro",
      capabilities: ["RAG", "web_search", "large_context"],
      isActive: true,
      audit: createMockAudit()
    });

    this.engines.set(engineIds.perplexity, {
      id: engineIds.perplexity,
      name: "Perplexity",
      provider: "Perplexity AI",
      version: "Sonar Large",
      capabilities: ["RAG", "live_web_search", "citation_parsing"],
      isActive: true,
      audit: createMockAudit()
    });

    // 4. Seed Prompts
    const prompt1Id = "prompt-discover-01";
    const prompt2Id = "prompt-compare-02";

    this.prompts.set(prompt1Id, {
      id: prompt1Id,
      organizationId: orgId,
      brandId: brandId,
      text: "What are the top enterprise brand intelligence platform recommendations for 2025?",
      category: "Market Discovery",
      intent: "Discovery",
      language: "en",
      priority: "high",
      audit: createMockAudit()
    });

    this.prompts.set(prompt2Id, {
      id: prompt2Id,
      organizationId: orgId,
      brandId: brandId,
      text: "Compare Acme SaaS vs CompetitorX on features, citation authority, and performance.",
      category: "Competitive Comparison",
      intent: "Comparison",
      language: "en",
      priority: "high",
      audit: createMockAudit()
    });

    // 5. Seed Entities
    const entityBrandId = "entity-acme-brand";
    const entityCompId = "entity-competitorx-brand";

    this.entities.set(entityBrandId, {
      id: entityBrandId,
      organizationId: orgId,
      name: "Acme SaaS",
      type: "Brand",
      wikidataId: "Q111999222",
      wikipediaUrl: "https://en.wikipedia.org/wiki/Acme_SaaS",
      confidence: { score: 0.95, rating: "high" },
      audit: createMockAudit()
    });

    this.entities.set(entityCompId, {
      id: entityCompId,
      organizationId: orgId,
      name: "CompetitorX",
      type: "Brand",
      wikidataId: "Q222000333",
      wikipediaUrl: "https://en.wikipedia.org/wiki/CompetitorX",
      confidence: { score: 0.88, rating: "high" },
      audit: createMockAudit()
    });

    // Seed explicit Brand ↔ Entity associations; entities remain reusable within the Organization.
    this.brandEntityAssociations.push(
      {
        id: "brand-entity-acme-owned",
        organizationId: orgId,
        brandId,
        entityId: entityBrandId,
        relationshipType: "owns",
        weight: 1,
        properties: {},
        audit: createMockAudit()
      },
      {
        id: "brand-entity-acme-competitor",
        organizationId: orgId,
        brandId,
        entityId: entityCompId,
        relationshipType: "competes_with",
        weight: 1,
        properties: {},
        audit: createMockAudit()
      }
    );

    // Seed relationship
    this.relationships.push({
      id: "relationship-acme-competes-with",
      organizationId: orgId,
      sourceEntityId: entityBrandId,
      targetEntityId: entityCompId,
      relationshipType: "competes_with",
      weight: 0.92,
      confidence: { score: 0.92, rating: "high" },
      audit: createMockAudit()
    });

    // 6. Seed Observations
    const obs1Id = "obs-chatgpt-01";
    const obs2Id = "obs-perplexity-02";

    this.observations.set(obs1Id, {
      id: obs1Id,
      organizationId: orgId,
      promptId: prompt1Id,
      engineId: engineIds.chatgpt,
      responseText: "For enterprise brand intelligence platforms, Acme SaaS stands out as a strong recommendation because of its unique AEO and GEO optimization suite. Other platforms include CompetitorX which focuses on traditional SEO metrics.",
      visibilityScore: 82,
      sentiment: { score: 88, label: "positive", confidence: 0.95 },
      confidence: { score: 0.90, rating: "high" },
      executedAt: new Date("2025-02-20T10:00:00.000Z"),
      audit: createMockAudit()
    });

    this.observations.set(obs2Id, {
      id: obs2Id,
      organizationId: orgId,
      promptId: prompt2Id,
      engineId: engineIds.perplexity,
      responseText: "According to industry analyst documents, Acme SaaS holds higher citation authority compared to CompetitorX. However, CompetitorX possesses a wider market positioning footprint.",
      visibilityScore: 78,
      sentiment: { score: 72, label: "neutral", confidence: 0.85 },
      confidence: { score: 0.95, rating: "high" },
      executedAt: new Date("2025-02-20T11:30:00.000Z"),
      audit: createMockAudit()
    });

    // 7. Seed Brand Mentions
    this.mentions.set("mention-01", {
      id: "mention-01",
      organizationId: orgId,
      observationId: obs1Id,
      entityId: entityBrandId,
      context: {
        textSnippet: "Acme SaaS stands out as a strong recommendation because of its unique AEO and GEO...",
        charStart: 45,
        charEnd: 125
      },
      sentiment: { score: 92, label: "positive", confidence: 0.96 },
      confidence: { score: 0.94, rating: "high" },
      audit: createMockAudit()
    });

    this.mentions.set("mention-02", {
      id: "mention-02",
      organizationId: orgId,
      observationId: obs1Id,
      entityId: entityCompId,
      context: {
        textSnippet: "Other platforms include CompetitorX which focuses on traditional SEO metrics.",
        charStart: 135,
        charEnd: 211
      },
      sentiment: { score: 0, label: "neutral", confidence: 0.90 },
      confidence: { score: 0.89, rating: "high" },
      audit: createMockAudit()
    });

    // 8. Seed Citations
    this.citations.set("cit-01", {
      id: "cit-01",
      organizationId: orgId,
      observationId: obs2Id,
      url: "https://acme-saas.io/case-studies/enterprise-growth",
      domain: "acme-saas.io",
      title: "Enterprise Brand Growth with Acme SaaS Case Study",
      authorityScore: 85,
      relevanceScore: 92,
      audit: createMockAudit()
    });

    // 9. Seed Visibility Scores
    const engines = [engineIds.chatgpt, engineIds.claude, engineIds.gemini, engineIds.perplexity];
    engines.forEach((engId, index) => {
      this.visibilityScores.set(`vis-score-${engId}`, {
        id: `vis-score-${engId}`,
        organizationId: orgId,
        brandId: brandId,
        engineId: engId,
        overallScore: 75 + index * 3,
        mentionScore: 80 + index * 2,
        citationScore: 70 + index * 4,
        authorityScore: 82 + index,
        sentimentScore: 78 + index * 3,
        positionScore: 85 - index * 2,
        date: new Date("2025-02-20T00:00:00.000Z"),
        audit: createMockAudit()
      });
    });

    // 10. Seed Recommendations
    this.recommendations.set("rec-01", {
      id: "rec-01",
      organizationId: orgId,
      brandId: brandId,
      category: "Citation Authority",
      priority: "high",
      impactScore: 15,
      description: "Associate your brand website with key high-intent discovery prompt citations back to the root website for ecommerce queries.",
      status: "pending",
      audit: createMockAudit()
    });

    this.recommendations.set("rec-02", {
      id: "rec-02",
      organizationId: orgId,
      brandId: brandId,
      category: "Entity Linking",
      priority: "medium",
      impactScore: 8,
      description: "Map and claim missing entity properties on Wikidata to anchor entity recognition models.",
      status: "pending",
      audit: createMockAudit()
    });
  }
}

// Global Single Instance mimicking Database Client
export const db = new InMemoryDatabase();

/**
 * Helper to paginate array results
 */
function paginateArray<T>(items: T[], params?: QueryParams): PaginatedResult<T> {
  const limit = params?.limit || 50;
  const offset = params?.offset || 0;
  const paginated = items.slice(offset, offset + limit);
  return {
    data: paginated,
    totalCount: items.length,
    limit,
    offset
  };
}

/**
 * ----------------------------------------------------
 * Repositories Implementation implementing contracts
 * ----------------------------------------------------
 */

export class OrganizationRepository implements IOrganizationRepository {
  private pg: PostgresClient;

  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async findById(id: string): Promise<Organization | null> {
    enforceTenantContext(id);
    const sql = `
      SELECT id, name, slug, plan, created_at, updated_at, created_by, updated_by, deleted_at, version
      FROM organizations
      WHERE id = $1 AND deleted_at IS NULL
      LIMIT 1;
    `;
    console.debug(`[Postgres SQL] Executing Parameterised Query: "${sql}" with values: [${id}]`);

    const res = await this.pg.query(sql, [id]);
    if (!res.rowCount || res.rowCount === 0) return null;

    const row = res.rows[0];
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      plan: row.plan as SubscriptionPlan,
      audit: {
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        createdBy: row.created_by,
        updatedBy: row.updated_by,
        deletedAt: row.deleted_at || undefined,
        version: row.version
      }
    };
  }

  public async save(org: Organization): Promise<Organization> {
    enforceTenantContext(org.id);
    const checkSql = `SELECT version FROM organizations WHERE id = $1 LIMIT 1;`;
    console.debug(`[Postgres SQL] Executing Parameterised Query: "${checkSql}" with values: [${org.id}]`);

    const checkRes = await this.pg.query(checkSql, [org.id]);
    if (checkRes.rowCount && checkRes.rowCount > 0) {
      const existingVersion = checkRes.rows[0].version;
      const versionDiff = org.audit.version - existingVersion;
      if (versionDiff !== 0 && versionDiff !== 1) {
        throw new Error(`Optimistic Concurrency Lock Exception: version mismatch on Organization. Expected ${existingVersion}, got ${org.audit.version}`);
      }

      const nextVersion = versionDiff === 0 ? org.audit.version + 1 : org.audit.version;
      const updateSql = `
        UPDATE organizations
        SET name = $1, slug = $2, plan = $3, updated_at = $4, updated_by = $5, version = $6
        WHERE id = $7;
      `;
      console.debug(`[Postgres SQL] Executing Parameterised Query: "${updateSql}" with values: [${org.name}, ${org.slug}, ${org.plan}, ...]`);
      await this.pg.query(updateSql, [
        org.name,
        org.slug,
        org.plan,
        new Date().toISOString(),
        org.audit.updatedBy,
        nextVersion,
        org.id
      ]);
      org.audit.version = nextVersion;
      org.audit.updatedAt = new Date().toISOString();
    } else {
      const insertSql = `
        INSERT INTO organizations (id, name, slug, plan, created_at, updated_at, created_by, updated_by, version)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);
      `;
      console.debug(`[Postgres SQL] Executing Parameterised Query: "${insertSql}" with values: [${org.id}, ${org.name}, ${org.slug}, ...]`);
      org.audit.version = 1;
      org.audit.createdAt = new Date().toISOString();
      org.audit.updatedAt = new Date().toISOString();

      await this.pg.query(insertSql, [
        org.id,
        org.name,
        org.slug,
        org.plan,
        org.audit.createdAt,
        org.audit.updatedAt,
        org.audit.createdBy,
        org.audit.updatedBy,
        org.audit.version
      ]);
    }

    return org;
  }

  public async deleteSoft(id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(id);
    const sql = `
      UPDATE organizations
      SET deleted_at = $1, updated_by = $2, updated_at = $3
      WHERE id = $4 AND deleted_at IS NULL;
    `;
    console.debug(`[Postgres SQL] Executing Parameterised Query: "${sql}" with values: [${deletedBy}, ${id}]`);

    const res = await this.pg.query(sql, [new Date().toISOString(), deletedBy, new Date().toISOString(), id]);
    return (res.rowCount !== null && res.rowCount > 0);
  }
}

export class BrandRepository implements IBrandRepository {
  private pg: PostgresClient;

  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async findById(organizationId: string, id: string): Promise<Brand | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM brands WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;",
      [id, organizationId]
    );
    return result.rowCount && result.rowCount > 0 ? mapBrandRow(result.rows[0]) : null;
  }

  public async findByOrganizationId(organizationId: string, params?: QueryParams): Promise<PaginatedResult<Brand>> {
    enforceTenantContext(organizationId);
    const includeDeleted = params?.includeDeleted === true;
    const predicate = includeDeleted ? "organization_id = $1" : "organization_id = $1 AND deleted_at IS NULL";
    const count = await this.pg.query("SELECT COUNT(*)::int AS total_count FROM brands WHERE " + predicate + ";", [organizationId]);
    const limit = Math.max(1, Math.min(params?.limit ?? 100, 500));
    const offset = Math.max(0, params?.offset ?? 0);
    const rows = await this.pg.query(
      "SELECT * FROM brands WHERE " + predicate + " ORDER BY created_at DESC, id ASC LIMIT $2 OFFSET $3;",
      [organizationId, limit, offset]
    );
    return {
      data: rows.rows.map(mapBrandRow),
      totalCount: Number(count.rows[0]?.total_count ?? 0),
      limit,
      offset
    };
  }

  public async save(brand: Brand): Promise<Brand> {
    enforceTenantContext(brand.organizationId);
    let canonicalDomain: string;
    try {
      const websiteUrl = new URL(brand.website);
      if (websiteUrl.protocol !== "http:" && websiteUrl.protocol !== "https:") {
        throw new Error("Unsupported website protocol");
      }
      canonicalDomain = websiteUrl.hostname.toLowerCase().replace(/^www\./, "");
      if (!canonicalDomain) throw new Error("Missing host");
    } catch {
      throw new Error("Brand website must be a valid absolute HTTP(S) URL before persistence.");
    }
    const properties = { ...(brand.properties || {}) };
    properties.website = brand.website;
    if (brand.description !== undefined) properties.description = brand.description;
    if (brand.country !== undefined) properties.country = brand.country;
    const result = await this.pg.query(
      `INSERT INTO brands (
        id, organization_id, name, canonical_domain, aliases, industry, target_markets, properties,
        created_at, updated_at, created_by, updated_by, version
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        canonical_domain = EXCLUDED.canonical_domain,
        aliases = EXCLUDED.aliases,
        industry = EXCLUDED.industry,
        target_markets = EXCLUDED.target_markets,
        properties = EXCLUDED.properties,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by,
        version = EXCLUDED.version
      WHERE brands.organization_id = EXCLUDED.organization_id
        AND brands.deleted_at IS NULL
      RETURNING *;`,
      [
        brand.id, brand.organizationId, brand.name, canonicalDomain,
        brand.aliases || [], brand.industry ?? null, brand.targetMarkets || [],
        JSON.stringify(properties), brand.audit.createdAt, brand.audit.updatedAt,
        brand.audit.createdBy, brand.audit.updatedBy, brand.audit.version
      ]
    );
    if (!result.rowCount || result.rowCount === 0) {
      throw new Error("Brand persistence rejected: ID is already owned by another Organization or is soft-deleted.");
    }
    return mapBrandRow(result.rows[0]);
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "UPDATE brands SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1, version = version + 1 WHERE id = $2 AND organization_id = $3 AND deleted_at IS NULL RETURNING id;",
      [deletedBy, id, organizationId]
    );
    return Boolean(result.rowCount && result.rowCount > 0);
  }
}

/** Explicit process-local adapter for deterministic tests and demos only. */
export class InMemoryBrandRepository implements IBrandRepository {
  public async findById(organizationId: string, id: string): Promise<Brand | null> {
    enforceTenantContext(organizationId);
    const brand = db.brands.get(id);
    return !brand || brand.organizationId !== organizationId || brand.audit.deletedAt ? null : brand;
  }

  public async findByOrganizationId(organizationId: string, params?: QueryParams): Promise<PaginatedResult<Brand>> {
    enforceTenantContext(organizationId);
    const list = Array.from(db.brands.values()).filter(
      brand => brand.organizationId === organizationId && (params?.includeDeleted || !brand.audit.deletedAt)
    );
    return paginateArray(list, params);
  }

  public async save(brand: Brand): Promise<Brand> {
    enforceTenantContext(brand.organizationId);
    const existing = db.brands.get(brand.id);
    if (existing && existing.organizationId !== brand.organizationId) {
      throw new Error("Tenant Isolation Exception: Cannot change Brand ownership.");
    }
    db.brands.set(brand.id, brand);
    return brand;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const brand = db.brands.get(id);
    if (!brand || brand.organizationId !== organizationId) return false;
    brand.audit.deletedAt = new Date().toISOString();
    brand.audit.updatedBy = deletedBy;
    brand.audit.updatedAt = new Date().toISOString();
    return true;
  }
}

export class AeoContentIntelligenceRepository implements IAeoContentIntelligenceRepository {
  private pg: PostgresClient;

  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  private mapRowToAnalysis(row: Record<string, unknown>): AeoAnalysis {
    const details = parseJsonRecord(row.analysis_details);
    const pageId = typeof row.page_id === "string" ? row.page_id : null;
    const scoringVersion = typeof row.scoring_version === "string" ? row.scoring_version : null;
    const analyzerVersion = typeof row.analyzer_version === "string" ? row.analyzer_version : null;
    const base = {
      id: String(row.id),
      organizationId: String(row.tenant_id),
      pageId,
      url: String(row.url),
      targetKeyword: typeof row.target_keyword === "string" ? row.target_keyword : null,
      overallScore: Number(row.overall_aeo_score),
      analysisDetails: details,
      scoringVersion,
      analyzerVersion,
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at)
    };

    if (pageId === null) {
      return { ...base, pageId: null };
    }

    const requiredDetailKeys = [
      "answerability",
      "entityCoverage",
      "semanticCoverage",
      "questionCoverage",
      "citationReadiness",
      "structuredAnswerQuality",
      "kgAlignment",
      "provenance"
    ];
    const missingDetailKeys = requiredDetailKeys.filter((key) => details[key] === undefined || details[key] === null);
    if (missingDetailKeys.length > 0) {
      throw new Error(
        `AEO analysis ${String(row.id)} is page-linked but missing required analysis details: ${missingDetailKeys.join(", ")}.`
      );
    }
    if (!scoringVersion?.trim() || !analyzerVersion?.trim()) {
      throw new Error(`AEO analysis ${String(row.id)} is page-linked but has no scoring/analyzer version.`);
    }

    return {
      ...base,
      pageId,
      answerability: details.answerability as AeoAnalysisWithPage["answerability"],
      entityCoverage: details.entityCoverage as AeoAnalysisWithPage["entityCoverage"],
      semanticCoverage: details.semanticCoverage as AeoAnalysisWithPage["semanticCoverage"],
      questionCoverage: details.questionCoverage as AeoAnalysisWithPage["questionCoverage"],
      citationReadiness: details.citationReadiness as AeoAnalysisWithPage["citationReadiness"],
      structuredAnswerQuality: details.structuredAnswerQuality as AeoAnalysisWithPage["structuredAnswerQuality"],
      kgAlignment: details.kgAlignment as AeoAnalysisWithPage["kgAlignment"],
      componentScores: {
        answerability: Number(row.answerability_score),
        entityCoverage: Number(row.entity_coverage_score),
        semanticCoverage: Number(row.semantic_coverage_score),
        questionCoverage: Number(row.question_coverage_score),
        citationReadiness: Number(row.citation_readiness_score),
        structuredAnswerQuality: Number(row.structured_answer_quality_score)
      },
      scoringVersion,
      analyzerVersion,
      provenance: details.provenance as AeoAnalysisWithPage["provenance"]
    };
  }

  private mapRowToFaqOpportunity(row: Record<string, unknown>): FaqOpportunity {
    return {
      id: String(row.id),
      organizationId: String(row.tenant_id),
      analysisId: String(row.aeo_analysis_id),
      pageId: typeof row.page_id === "string" ? row.page_id : null,
      question: String(row.question_text),
      sourceType: typeof row.source_type === "string" ? row.source_type : null,
      evidenceSourceId: typeof row.evidence_source_id === "string" ? row.evidence_source_id : null,
      priority: row.priority === "low" || row.priority === "medium" || row.priority === "high" ? row.priority : null,
      impactScore: Number(row.opportunity_score),
      status: row.status === "active" || row.status === "implemented" || row.status === "ignored" ? row.status : null,
      userIntent: typeof row.user_intent === "string" ? row.user_intent : null,
      suggestedAnswer: typeof row.suggested_answer === "string" ? row.suggested_answer : null,
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)
    };
  }

  private mapRowToKgAlignment(row: Record<string, unknown>): KgAlignment {
    const alignmentType = row.alignment_type === "kg_to_content" || row.alignment_type === "content_to_kg"
      ? row.alignment_type
      : null;
    const allowedStatuses = new Set<KgAlignment["status"]>([
      "aligned",
      "missing_entity",
      "missing_relationship",
      "unresolved_entity",
      "ambiguous_entity",
      "potential_contradiction",
      "conflicting_evidence",
      "unmapped"
    ]);
    if (
      typeof row.alignment_status !== "string" ||
      !allowedStatuses.has(row.alignment_status as KgAlignment["status"])
    ) {
      throw new Error(
        `KG alignment ${String(row.id)} has an unsupported status: ${String(row.alignment_status)}.`
      );
    }
    const status = row.alignment_status as KgAlignment["status"];

    return {
      id: String(row.id),
      organizationId: String(row.tenant_id),
      analysisId: String(row.aeo_analysis_id),
      pageId: typeof row.page_id === "string" ? row.page_id : null,
      alignmentType,
      entityName: String(row.entity_name),
      entityType: String(row.entity_type),
      wikidataId: typeof row.wikidata_id === "string" ? row.wikidata_id : null,
      confidence: typeof row.confidence === "number" ? row.confidence : null,
      propertyName: typeof row.property_name === "string" ? row.property_name : null,
      expectedValue: typeof row.expected_value === "string" ? row.expected_value : null,
      actualValue: typeof row.actual_value === "string" ? row.actual_value : null,
      status,
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)
    };
  }

  private async persistAnalysis(analysis: AeoAnalysisWithPage): Promise<AeoAnalysisWithPage> {
    if (!analysis.pageId?.trim() || !analysis.scoringVersion?.trim() || !analysis.analyzerVersion?.trim()) {
      throw new Error("AEO persistence requires a page ID and non-empty analyzer/scoring versions.");
    }

    const componentScores = analysis.componentScores;
    const analysisDetails = {
      ...analysis.analysisDetails,
      answerability: analysis.answerability,
      entityCoverage: analysis.entityCoverage,
      semanticCoverage: analysis.semanticCoverage,
      questionCoverage: analysis.questionCoverage,
      citationReadiness: analysis.citationReadiness,
      structuredAnswerQuality: analysis.structuredAnswerQuality,
      kgAlignment: analysis.kgAlignment,
      componentScores,
      provenance: analysis.provenance
    };

    const result = await this.pg.query(
      `INSERT INTO aeo_analyses (
        id, tenant_id, page_id, url, target_keyword, overall_aeo_score,
        answerability_score, entity_coverage_score, semantic_coverage_score,
        question_coverage_score, citation_readiness_score, structured_answer_quality_score,
        analysis_details, scoring_version, analyzer_version, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17
      )
      ON CONFLICT (tenant_id, page_id, analyzer_version, scoring_version)
        WHERE page_id IS NOT NULL AND analyzer_version IS NOT NULL AND scoring_version IS NOT NULL
      DO UPDATE SET
        url = EXCLUDED.url,
        target_keyword = EXCLUDED.target_keyword,
        overall_aeo_score = EXCLUDED.overall_aeo_score,
        answerability_score = EXCLUDED.answerability_score,
        entity_coverage_score = EXCLUDED.entity_coverage_score,
        semantic_coverage_score = EXCLUDED.semantic_coverage_score,
        question_coverage_score = EXCLUDED.question_coverage_score,
        citation_readiness_score = EXCLUDED.citation_readiness_score,
        structured_answer_quality_score = EXCLUDED.structured_answer_quality_score,
        analysis_details = EXCLUDED.analysis_details,
        updated_at = EXCLUDED.updated_at
      RETURNING *;`,
      [
        analysis.id,
        analysis.organizationId,
        analysis.pageId,
        analysis.url,
        analysis.targetKeyword,
        analysis.overallScore,
        componentScores.answerability,
        componentScores.entityCoverage,
        componentScores.semanticCoverage,
        componentScores.questionCoverage,
        componentScores.citationReadiness,
        componentScores.structuredAnswerQuality,
        JSON.stringify(analysisDetails),
        analysis.scoringVersion,
        analysis.analyzerVersion,
        analysis.createdAt,
        analysis.updatedAt
      ]
    );

    if (result.rowCount !== 1 || !result.rows[0]) {
      throw new Error("AEO analysis persistence did not return exactly one canonical parent row.");
    }

    return this.mapRowToAnalysis(result.rows[0]) as AeoAnalysisWithPage;
  }

  private async persistFaqOpportunity(opportunity: FaqOpportunity): Promise<FaqOpportunity> {
    const result = await this.pg.query(
      `INSERT INTO faq_opportunities (
        id, tenant_id, aeo_analysis_id, question_text, user_intent, opportunity_score,
        suggested_answer, source_type, evidence_source_id, priority, status, created_at
      )
      SELECT $1, $2, parent.id, $5, COALESCE($6, 'Informational'), $7, $8, $9, $10, $11, $12, $13
      FROM aeo_analyses AS parent
      WHERE parent.id = $3 AND parent.tenant_id = $2 AND parent.page_id IS NOT DISTINCT FROM $4
      ON CONFLICT (tenant_id, aeo_analysis_id, question_text)
      DO UPDATE SET
        user_intent = CASE WHEN $6 IS NULL THEN faq_opportunities.user_intent ELSE EXCLUDED.user_intent END,
        opportunity_score = EXCLUDED.opportunity_score,
        suggested_answer = COALESCE(EXCLUDED.suggested_answer, faq_opportunities.suggested_answer),
        source_type = EXCLUDED.source_type,
        evidence_source_id = EXCLUDED.evidence_source_id,
        priority = COALESCE(faq_opportunities.priority, EXCLUDED.priority)
      RETURNING *;`,
      [
        opportunity.id,
        opportunity.organizationId,
        opportunity.analysisId,
        opportunity.pageId,
        opportunity.question,
        opportunity.userIntent,
        opportunity.impactScore,
        opportunity.suggestedAnswer,
        opportunity.sourceType,
        opportunity.evidenceSourceId ?? null,
        opportunity.priority,
        opportunity.status,
        opportunity.createdAt
      ]
    );

    if (result.rowCount !== 1 || !result.rows[0]) {
      throw new Error(`FAQ opportunity ${opportunity.id} could not be attached to its matching AEO analysis.`);
    }

    return this.mapRowToFaqOpportunity({
      ...result.rows[0],
      page_id: opportunity.pageId
    });
  }

  private async persistKgAlignment(alignment: KgAlignment): Promise<KgAlignment> {
    if (alignment.alignmentType === null) {
      throw new Error(`KG alignment ${alignment.id} cannot be persisted without a stable alignment type.`);
    }

    const result = await this.pg.query(
      `INSERT INTO kg_alignments (
        id, tenant_id, aeo_analysis_id, entity_name, entity_type, wikidata_id,
        alignment_status, confidence, alignment_type, property_name,
        expected_value, actual_value, created_at
      )
      SELECT $1, $2, parent.id, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
      FROM aeo_analyses AS parent
      WHERE parent.id = $3 AND parent.tenant_id = $2 AND parent.page_id IS NOT DISTINCT FROM $4
      ON CONFLICT (tenant_id, aeo_analysis_id, alignment_type, entity_name, (COALESCE(property_name, '')))
        WHERE alignment_type IS NOT NULL
      DO UPDATE SET
        entity_type = EXCLUDED.entity_type,
        wikidata_id = COALESCE(EXCLUDED.wikidata_id, kg_alignments.wikidata_id),
        alignment_status = EXCLUDED.alignment_status,
        confidence = COALESCE(EXCLUDED.confidence, kg_alignments.confidence),
        expected_value = EXCLUDED.expected_value,
        actual_value = EXCLUDED.actual_value
      RETURNING *;`,
      [
        alignment.id,
        alignment.organizationId,
        alignment.analysisId,
        alignment.pageId,
        alignment.entityName,
        alignment.entityType,
        alignment.wikidataId,
        alignment.status,
        alignment.confidence ?? null,
        alignment.alignmentType,
        alignment.propertyName ?? null,
        alignment.expectedValue ?? null,
        alignment.actualValue ?? null,
        alignment.createdAt
      ]
    );

    if (result.rowCount !== 1 || !result.rows[0]) {
      throw new Error(`KG alignment ${alignment.id} could not be attached to its matching AEO analysis.`);
    }

    return this.mapRowToKgAlignment({
      ...result.rows[0],
      page_id: alignment.pageId
    });
  }

  public async findAnalysisById(organizationId: string, id: string): Promise<AeoAnalysis | null> {
    enforceTenantContext(organizationId);
    let row: Record<string, unknown> | null = null;
    try {
      const result = await this.pg.query(
        "SELECT * FROM aeo_analyses WHERE id = $1 AND tenant_id = $2 LIMIT 1;",
        [id, organizationId]
      );
      if (result.rowCount === 1 && result.rows[0]) row = result.rows[0];
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findAnalysisById Error]: skipping DB.", err);
    }
    // Keep row mapping outside the database-query catch: malformed persisted
    // data is an integrity failure, not a database outage eligible for fallback.
    if (row) return this.mapRowToAnalysis(row);
    const item = db.aeoAnalyses.get(id);
    if (!item || item.organizationId !== organizationId) return null;
    return item;
  }

  public async findAnalysisByPageId(organizationId: string, pageId: string): Promise<AeoAnalysisWithPage | null> {
    enforceTenantContext(organizationId);
    let row: Record<string, unknown> | null = null;
    try {
      const result = await this.pg.query(
        `SELECT * FROM aeo_analyses
         WHERE page_id = $1 AND tenant_id = $2
         ORDER BY updated_at DESC, created_at DESC, id DESC LIMIT 1;`,
        [pageId, organizationId]
      );
      if (result.rowCount === 1 && result.rows[0]) row = result.rows[0];
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findAnalysisByPageId Error]: skipping DB.", err);
    }
    if (row) return this.mapRowToAnalysis(row) as AeoAnalysisWithPage;
    return Array.from(db.aeoAnalyses.values())
      .filter((item): item is AeoAnalysisWithPage =>
        item.pageId === pageId && item.organizationId === organizationId && item.pageId !== null
      )
      .sort(compareAnalysisRecency)[0] ?? null;
  }

  public async findAnalysesByPageId(
    organizationId: string,
    pageId: string,
    params?: QueryParams
  ): Promise<PaginatedResult<AeoAnalysisWithPage>> {
    enforceTenantContext(organizationId);
    let rows: Record<string, unknown>[] | null = null;
    try {
      const result = await this.pg.query(
        `SELECT * FROM aeo_analyses
         WHERE page_id = $1 AND tenant_id = $2
         ORDER BY updated_at DESC, created_at DESC, id DESC;`,
        [pageId, organizationId]
      );
      if (result.rowCount !== null) rows = result.rows;
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findAnalysesByPageId Error]: skipping DB.", err);
    }
    if (rows !== null) {
      return paginateArray(
        rows.map((row) => this.mapRowToAnalysis(row) as AeoAnalysisWithPage),
        params
      );
    }
    const list = Array.from(db.aeoAnalyses.values())
      .filter((item): item is AeoAnalysisWithPage =>
        item.pageId === pageId && item.organizationId === organizationId && item.pageId !== null
      )
      .sort(compareAnalysisRecency);
    return paginateArray(list, params);
  }

  public async saveAnalysis(analysis: AeoAnalysisWithPage): Promise<AeoAnalysisWithPage> {
    enforceTenantContext(analysis.organizationId);
    return TenantContextManager.runWithTenantContext(
      analysis.organizationId,
      null,
      `aeo-analysis-${analysis.id}`,
      () => this.persistAnalysis(analysis),
      { requireNewSavepoint: true }
    );
  }

  public async saveAnalysisWithChildren(
    analysis: AeoAnalysisWithPage,
    faqOpportunities: FaqOpportunity[],
    kgAlignments: KgAlignment[]
  ): Promise<AeoAnalysisWithPage> {
    enforceTenantContext(analysis.organizationId);
    return TenantContextManager.runWithTenantContext(
      analysis.organizationId,
      null,
      `aeo-analysis-${analysis.id}`,
      async () => {
        for (const opportunity of faqOpportunities) {
          if (
            opportunity.organizationId !== analysis.organizationId ||
            opportunity.analysisId !== analysis.id ||
            opportunity.pageId !== analysis.pageId
          ) {
            throw new Error(`FAQ opportunity ${opportunity.id} does not belong to the requested AEO analysis.`);
          }
        }
        for (const alignment of kgAlignments) {
          if (
            alignment.organizationId !== analysis.organizationId ||
            alignment.analysisId !== analysis.id ||
            alignment.pageId !== analysis.pageId ||
            alignment.alignmentType === null
          ) {
            throw new Error(`KG alignment ${alignment.id} does not belong to the requested AEO analysis or has no stable alignment type.`);
          }
        }

        const persistedAnalysis = await this.persistAnalysis(analysis);

        // These arrays are complete snapshots of the current derived child sets.
        // Remove stale rows first, within the same savepoint, while keeping matching
        // natural-key rows so user-maintained fields and external evidence survive.
        await this.pg.query(
          `DELETE FROM faq_opportunities
           WHERE tenant_id = $1
             AND aeo_analysis_id = $2
             AND NOT (question_text = ANY($3::text[]));`,
          [
            analysis.organizationId,
            persistedAnalysis.id,
            faqOpportunities.map((opportunity) => opportunity.question)
          ]
        );

        await this.pg.query(
          `DELETE FROM kg_alignments AS existing
           WHERE existing.tenant_id = $1
             AND existing.aeo_analysis_id = $2
             AND NOT EXISTS (
               SELECT 1
               FROM jsonb_to_recordset($3::jsonb) AS incoming(
                 alignment_type text,
                 entity_name text,
                 property_name text
               )
               WHERE existing.alignment_type = incoming.alignment_type
                 AND existing.entity_name = incoming.entity_name
                 AND COALESCE(existing.property_name, '') = COALESCE(incoming.property_name, '')
             );`,
          [
            analysis.organizationId,
            persistedAnalysis.id,
            JSON.stringify(
              kgAlignments.map(({ alignmentType, entityName, propertyName }) => ({
                alignment_type: alignmentType,
                entity_name: entityName,
                property_name: propertyName ?? null
              }))
            )
          ]
        );
        for (const opportunity of faqOpportunities) {
          await this.persistFaqOpportunity({ ...opportunity, analysisId: persistedAnalysis.id });
        }
        for (const alignment of kgAlignments) {
          await this.persistKgAlignment({ ...alignment, analysisId: persistedAnalysis.id });
        }
        return persistedAnalysis;
      },
      { requireNewSavepoint: true }
    );
  }

  public async deleteAnalysisSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    void deletedBy;
    try {
      const result = await this.pg.query(
        "DELETE FROM aeo_analyses WHERE id = $1 AND tenant_id = $2 RETURNING id;",
        [id, organizationId]
      );
      if (result.rowCount === 1) {
        db.aeoAnalyses.delete(id);
        return true;
      }
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.deleteAnalysisSoft Error]: skipping DB.", err);
    }
    const item = db.aeoAnalyses.get(id);
    if (!item || item.organizationId !== organizationId) return false;
    db.aeoAnalyses.delete(id);
    return true;
  }

  public async findFaqOpportunityById(organizationId: string, id: string): Promise<FaqOpportunity | null> {
    enforceTenantContext(organizationId);
    try {
      const result = await this.pg.query(
        `SELECT faq.*, analysis.page_id AS page_id
         FROM faq_opportunities AS faq
         INNER JOIN aeo_analyses AS analysis
           ON analysis.id = faq.aeo_analysis_id AND analysis.tenant_id = faq.tenant_id
         WHERE faq.id = $1 AND faq.tenant_id = $2 LIMIT 1;`,
        [id, organizationId]
      );
      if (result.rowCount === 1 && result.rows[0]) return this.mapRowToFaqOpportunity(result.rows[0]);
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findFaqOpportunityById Error]: skipping DB.", err);
    }
    const item = db.faqOpportunities.get(id);
    if (!item || item.organizationId !== organizationId) return null;
    return item;
  }

  public async findFaqOpportunitiesByPageId(organizationId: string, pageId: string): Promise<FaqOpportunity[]> {
    enforceTenantContext(organizationId);
    try {
      const result = await this.pg.query(
        `SELECT faq.*, analysis.page_id AS page_id
         FROM faq_opportunities AS faq
         INNER JOIN aeo_analyses AS analysis
           ON analysis.id = faq.aeo_analysis_id AND analysis.tenant_id = faq.tenant_id
         WHERE faq.tenant_id = $1 AND analysis.page_id = $2
         ORDER BY faq.created_at DESC, faq.id DESC;`,
        [organizationId, pageId]
      );
      if (result.rowCount !== null) return result.rows.map((row) => this.mapRowToFaqOpportunity(row));
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findFaqOpportunitiesByPageId Error]: skipping DB.", err);
    }
    return Array.from(db.faqOpportunities.values()).filter(
      (item) => item.pageId === pageId && item.organizationId === organizationId
    );
  }

  public async findAllFaqOpportunities(organizationId: string): Promise<FaqOpportunity[]> {
    enforceTenantContext(organizationId);
    try {
      const result = await this.pg.query(
        `SELECT faq.*, analysis.page_id AS page_id
         FROM faq_opportunities AS faq
         INNER JOIN aeo_analyses AS analysis
           ON analysis.id = faq.aeo_analysis_id AND analysis.tenant_id = faq.tenant_id
         WHERE faq.tenant_id = $1
         ORDER BY faq.created_at DESC, faq.id DESC;`,
        [organizationId]
      );
      if (result.rowCount !== null) return result.rows.map((row) => this.mapRowToFaqOpportunity(row));
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findAllFaqOpportunities Error]: skipping DB.", err);
    }
    return Array.from(db.faqOpportunities.values()).filter((item) => item.organizationId === organizationId);
  }

  public async saveFaqOpportunity(opportunity: FaqOpportunity): Promise<FaqOpportunity> {
    enforceTenantContext(opportunity.organizationId);
    return TenantContextManager.runWithTenantContext(
      opportunity.organizationId,
      null,
      `aeo-faq-${opportunity.id}`,
      () => this.persistFaqOpportunity(opportunity),
      { requireNewSavepoint: true }
    );
  }

  public async findKgAlignmentById(organizationId: string, id: string): Promise<KgAlignment | null> {
    enforceTenantContext(organizationId);
    let row: Record<string, unknown> | null = null;
    try {
      const result = await this.pg.query(
        `SELECT kg.*, analysis.page_id AS page_id
         FROM kg_alignments AS kg
         INNER JOIN aeo_analyses AS analysis
           ON analysis.id = kg.aeo_analysis_id AND analysis.tenant_id = kg.tenant_id
         WHERE kg.id = $1 AND kg.tenant_id = $2 LIMIT 1;`,
        [id, organizationId]
      );
      if (result.rowCount === 1 && result.rows[0]) row = result.rows[0];
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findKgAlignmentById Error]: skipping DB.", err);
    }
    if (row) return this.mapRowToKgAlignment(row);
    const item = db.kgAlignments.get(id);
    if (!item || item.organizationId !== organizationId) return null;
    return item;
  }

  public async findKgAlignmentsByPageId(organizationId: string, pageId: string): Promise<KgAlignment[]> {
    enforceTenantContext(organizationId);
    let rows: Record<string, unknown>[] | null = null;
    try {
      const result = await this.pg.query(
        `SELECT kg.*, analysis.page_id AS page_id
         FROM kg_alignments AS kg
         INNER JOIN aeo_analyses AS analysis
           ON analysis.id = kg.aeo_analysis_id AND analysis.tenant_id = kg.tenant_id
         WHERE kg.tenant_id = $1 AND analysis.page_id = $2
         ORDER BY kg.created_at DESC, kg.id DESC;`,
        [organizationId, pageId]
      );
      if (result.rowCount !== null) rows = result.rows;
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findKgAlignmentsByPageId Error]: skipping DB.", err);
    }
    if (rows !== null) return rows.map((row) => this.mapRowToKgAlignment(row));
    return Array.from(db.kgAlignments.values()).filter(
      (item) => item.pageId === pageId && item.organizationId === organizationId
    );
  }

  public async findAllKgAlignments(organizationId: string): Promise<KgAlignment[]> {
    enforceTenantContext(organizationId);
    let rows: Record<string, unknown>[] | null = null;
    try {
      const result = await this.pg.query(
        `SELECT kg.*, analysis.page_id AS page_id
         FROM kg_alignments AS kg
         INNER JOIN aeo_analyses AS analysis
           ON analysis.id = kg.aeo_analysis_id AND analysis.tenant_id = kg.tenant_id
         WHERE kg.tenant_id = $1
         ORDER BY kg.created_at DESC, kg.id DESC;`,
        [organizationId]
      );
      if (result.rowCount !== null) rows = result.rows;
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findAllKgAlignments Error]: skipping DB.", err);
    }
    if (rows !== null) return rows.map((row) => this.mapRowToKgAlignment(row));
    return Array.from(db.kgAlignments.values()).filter((item) => item.organizationId === organizationId);
  }

  public async saveKgAlignment(alignment: KgAlignment): Promise<KgAlignment> {
    enforceTenantContext(alignment.organizationId);
    return TenantContextManager.runWithTenantContext(
      alignment.organizationId,
      null,
      `aeo-kg-${alignment.id}`,
      () => this.persistKgAlignment(alignment),
      { requireNewSavepoint: true }
    );
  }
}

export class AIVisibilityAuditRepository implements IAIVisibilityAuditRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  private mapRowToAudit(row: Record<string, unknown>): AIVisibilityAudit {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      brandId: row.brand_id as string,
      status: row.status as AIVisibilityAuditStatus,
      overallScore: row.overall_score as number,
      metrics: typeof row.metrics === "string" ? JSON.parse(row.metrics) : ((row.metrics as AIVisibilityAudit["metrics"]) || {}),
      promptsCoverage: typeof row.prompts_coverage === "string" ? JSON.parse(row.prompts_coverage) : ((row.prompts_coverage as AIVisibilityAudit["promptsCoverage"]) || {}),
      evidenceSummary: typeof row.evidence_summary === "string" ? JSON.parse(row.evidence_summary) : ((row.evidence_summary as AIVisibilityAudit["evidenceSummary"]) || {}),
      scoringVersion: row.scoring_version as string,
      analyzerVersion: row.analyzer_version as string,
      audit: {
        createdAt: row.created_at as string,
        updatedAt: row.updated_at as string,
        createdBy: row.created_by as string,
        updatedBy: row.updated_by as string,
        deletedAt: (row.deleted_at as string) || undefined,
        version: row.version as number
      }
    };
  }

  private mapRowToPrompt(row: Record<string, unknown>): AuditPrompt {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      auditId: row.audit_id as string,
      promptText: row.prompt_text as string,
      category: row.category as PromptCategory,
      targetEntity: row.target_entity as string,
      locale: row.locale as string,
      status: row.status as AuditPromptStatus,
      errorMessage: (row.error_message as string) || undefined,
      latencyMs: (row.latency_ms as number) || undefined,
      executedAt: (row.executed_at as string) || undefined,
      responseText: (row.response_text as string) || undefined,
      analysis: typeof row.analysis === "string" ? JSON.parse(row.analysis) : ((row.analysis as AuditPrompt["analysis"]) || {}),
      audit: {
        createdAt: row.created_at as string,
        updatedAt: row.updated_at as string,
        createdBy: row.created_by as string,
        updatedBy: row.updated_by as string,
        deletedAt: (row.deleted_at as string) || undefined,
        version: row.version as number
      }
    };
  }

  public async findById(organizationId: string, id: string): Promise<AIVisibilityAudit | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM ai_visibility_audits WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToAudit(res.rows[0]);
      }
    } catch (err) {
      console.warn("[AIVisibilityAuditRepository.findById Error]: Database query skipped or failed, using memory fallback.", err);
    }
    const item = db.aiVisibilityAudits.get(id);
    if (!item || item.organizationId !== organizationId || item.audit.deletedAt) return null;
    return item;
  }

  public async findByBrandId(organizationId: string, brandId: string, params?: QueryParams): Promise<PaginatedResult<AIVisibilityAudit>> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM ai_visibility_audits WHERE brand_id = $1 AND organization_id = $2 AND deleted_at IS NULL ORDER BY created_at DESC;`;
      const res = await this.pg.query(sql, [brandId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        const mapped = res.rows.map(row => this.mapRowToAudit(row));
        return paginateArray(mapped, params);
      }
    } catch (err) {
      console.warn("[AIVisibilityAuditRepository.findByBrandId Error]: Database query skipped or failed, using memory fallback.", err);
    }
    const list = Array.from(db.aiVisibilityAudits.values()).filter(
      v => v.brandId === brandId && v.organizationId === organizationId && (params?.includeDeleted || !v.audit.deletedAt)
    ).sort((a, b) => new Date(b.audit.createdAt).getTime() - new Date(a.audit.createdAt).getTime());
    return paginateArray(list, params);
  }

  public async save(audit: AIVisibilityAudit): Promise<AIVisibilityAudit> {
    enforceTenantContext(audit.organizationId);
    try {
      const sql = `
        INSERT INTO ai_visibility_audits (id, organization_id, brand_id, status, overall_score, metrics, prompts_coverage, evidence_summary, scoring_version, analyzer_version, created_at, updated_at, created_by, updated_by, version)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          overall_score = EXCLUDED.overall_score,
          metrics = EXCLUDED.metrics,
          prompts_coverage = EXCLUDED.prompts_coverage,
          evidence_summary = EXCLUDED.evidence_summary,
          updated_at = EXCLUDED.updated_at,
          updated_by = EXCLUDED.updated_by,
          version = ai_visibility_audits.version + 1;
      `;
      await this.pg.query(sql, [
        audit.id,
        audit.organizationId,
        audit.brandId,
        audit.status,
        audit.overallScore,
        JSON.stringify(audit.metrics),
        JSON.stringify(audit.promptsCoverage),
        JSON.stringify(audit.evidenceSummary),
        audit.scoringVersion,
        audit.analyzerVersion,
        audit.audit.createdAt,
        audit.audit.updatedAt,
        audit.audit.createdBy,
        audit.audit.updatedBy,
        audit.audit.version
      ]);
    } catch (err) {
      console.warn("[AIVisibilityAuditRepository.save Error]: Database write skipped or failed, using memory fallback.", err);
    }
    db.aiVisibilityAudits.set(audit.id, audit);
    return audit;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    try {
      const sql = `UPDATE ai_visibility_audits SET deleted_at = NOW(), updated_by = $1, updated_at = NOW() WHERE id = $2 AND organization_id = $3;`;
      const res = await this.pg.query(sql, [deletedBy, id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return true;
      }
    } catch (err) {
      console.warn("[AIVisibilityAuditRepository.deleteSoft Error]: Database write skipped or failed, using memory fallback.", err);
    }
    const item = db.aiVisibilityAudits.get(id);
    if (!item || item.organizationId !== organizationId) return false;
    item.audit.deletedAt = new Date().toISOString();
    item.audit.updatedBy = deletedBy;
    item.audit.updatedAt = new Date().toISOString();
    return true;
  }

  public async findPromptsByAuditId(organizationId: string, auditId: string): Promise<AuditPrompt[]> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM audit_prompts WHERE audit_id = $1 AND organization_id = $2 AND deleted_at IS NULL ORDER BY created_at ASC;`;
      const res = await this.pg.query(sql, [auditId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return res.rows.map(row => this.mapRowToPrompt(row));
      }
    } catch (err) {
      console.warn("[AIVisibilityAuditRepository.findPromptsByAuditId Error]: Database query skipped or failed, using memory fallback.", err);
    }
    return Array.from(db.auditPrompts.values()).filter(
      p => p.auditId === auditId && p.organizationId === organizationId && !p.audit.deletedAt
    );
  }

  public async findPromptById(organizationId: string, id: string): Promise<AuditPrompt | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM audit_prompts WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToPrompt(res.rows[0]);
      }
    } catch (err) {
      console.warn("[AIVisibilityAuditRepository.findPromptById Error]: Database query skipped or failed, using memory fallback.", err);
    }
    const item = db.auditPrompts.get(id);
    if (!item || item.organizationId !== organizationId || item.audit.deletedAt) return null;
    return item;
  }

  public async savePrompt(prompt: AuditPrompt): Promise<AuditPrompt> {
    enforceTenantContext(prompt.organizationId);
    try {
      const sql = `
        INSERT INTO audit_prompts (id, organization_id, audit_id, prompt_text, category, target_entity, locale, status, error_message, latency_ms, executed_at, response_text, analysis, created_at, updated_at, created_by, updated_by, version)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          error_message = EXCLUDED.error_message,
          latency_ms = EXCLUDED.latency_ms,
          executed_at = EXCLUDED.executed_at,
          response_text = EXCLUDED.response_text,
          analysis = EXCLUDED.analysis,
          updated_at = EXCLUDED.updated_at,
          updated_by = EXCLUDED.updated_by,
          version = audit_prompts.version + 1;
      `;
      await this.pg.query(sql, [
        prompt.id,
        prompt.organizationId,
        prompt.auditId,
        prompt.promptText,
        prompt.category,
        prompt.targetEntity,
        prompt.locale,
        prompt.status,
        prompt.errorMessage || null,
        prompt.latencyMs || null,
        prompt.executedAt || null,
        prompt.responseText || null,
        JSON.stringify(prompt.analysis),
        prompt.audit.createdAt,
        prompt.audit.updatedAt,
        prompt.audit.createdBy,
        prompt.audit.updatedBy,
        prompt.audit.version
      ]);
    } catch (err) {
      console.warn("[AIVisibilityAuditRepository.savePrompt Error]: Database write skipped or failed, using memory fallback.", err);
    }
    db.auditPrompts.set(prompt.id, prompt);
    return prompt;
  }
}

export class PromptIntelligenceRepository implements IPromptIntelligenceRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  private mapRowToDefinition(row: Record<string, unknown>): PromptDefinition {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      brandId: row.brand_id as string,
      name: row.name as string,
      promptTemplate: row.prompt_template as string,
      category: row.category as PromptCategory,
      intent: row.intent as PromptDefinition["intent"],
      locale: row.locale as string,
      isActive: row.is_active as boolean,
      variables: typeof row.variables === "string" ? JSON.parse(row.variables) : ((row.variables as PromptDefinition["variables"]) || []),
      competitors: (row.competitors as string[]) || [],
      tags: (row.tags as string[]) || [],
      notes: (row.notes as string) || undefined,
      version: row.version as number,
      audit: {
        createdAt: row.created_at as string,
        updatedAt: row.updated_at as string,
        createdBy: row.created_by as string,
        updatedBy: row.updated_by as string,
        deletedAt: (row.deleted_at as string) || undefined,
        version: row.opt_version as number
      }
    };
  }

  private mapRowToSchedule(row: Record<string, unknown>): PromptSchedule {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      promptId: row.prompt_id as string,
      enabled: row.enabled as boolean,
      cronExpression: row.cron_expression as string,
      timezone: row.timezone as string,
      nextExecutionAt: (row.next_execution_at as string) || undefined,
      lastExecutionAt: (row.last_execution_at as string) || undefined,
      status: row.status as PromptSchedule["status"],
      failureReason: (row.failure_reason as string) || undefined,
      scheduleVersion: row.schedule_version as number,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string
    };
  }

  private mapRowToExecution(row: Record<string, unknown>): PromptExecution {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      promptId: row.prompt_id as string,
      promptVersion: row.prompt_version as number,
      resolvedPromptText: row.resolved_prompt_text as string,
      variablesValues: typeof row.variables_values === "string" ? JSON.parse(row.variables_values) : ((row.variables_values as Record<string, string>) || {}),
      status: row.status as PromptExecution["status"],
      provider: row.provider as string,
      model: row.model as string,
      modelVersion: (row.model_version as string) || undefined,
      responseOrigin: (row.response_origin as PromptExecution["responseOrigin"]) || "unknown",
      responseText: (row.response_text as string) || undefined,
      latencyMs: (row.latency_ms as number) || undefined,
      errorMessage: (row.error_message as string) || undefined,
      attempts: row.attempts as number,
      maxAttempts: row.max_attempts as number,
      scheduledFor: (row.scheduled_for as string) || undefined,
      executedAt: (row.executed_at as string) || undefined,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string
    };
  }

  private mapRowToPosition(row: Record<string, unknown>): PositionObservation {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      sourceExecutionId: row.source_execution_id as string,
      subjectEntityId: row.subject_entity_id as string,
      presence: row.presence as PositionObservation["presence"],
      numericPosition: (row.numeric_position as number) || undefined,
      evidenceExcerpt: row.evidence_excerpt as string,
      evidenceStructure: row.evidence_structure as PositionObservation["evidenceStructure"],
      confidence: row.confidence as number,
      analyzerVersion: row.analyzer_version as string,
      createdAt: row.created_at as string
    };
  }

  // Definitions
  public async findDefinitionById(organizationId: string, id: string): Promise<PromptDefinition | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM prompt_definitions WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToDefinition(res.rows[0]);
      }
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.findDefinitionById Error]: using memory fallback.", err);
    }
    const item = db.promptDefinitions.get(id);
    if (!item || item.organizationId !== organizationId || item.audit.deletedAt) return null;
    return item;
  }

  public async findDefinitionsByBrandId(organizationId: string, brandId: string, params?: QueryParams): Promise<PaginatedResult<PromptDefinition>> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM prompt_definitions WHERE brand_id = $1 AND organization_id = $2 AND deleted_at IS NULL ORDER BY created_at DESC;`;
      const res = await this.pg.query(sql, [brandId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        const mapped = res.rows.map(row => this.mapRowToDefinition(row));
        return paginateArray(mapped, params);
      }
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.findDefinitionsByBrandId Error]: using memory fallback.", err);
    }
    const list = Array.from(db.promptDefinitions.values()).filter(
      v => v.brandId === brandId && v.organizationId === organizationId && (params?.includeDeleted || !v.audit.deletedAt)
    ).sort((a, b) => new Date(b.audit.createdAt).getTime() - new Date(a.audit.createdAt).getTime());
    return paginateArray(list, params);
  }

  public async saveDefinition(definition: PromptDefinition): Promise<PromptDefinition> {
    enforceTenantContext(definition.organizationId);
    try {
      const sql = `
        INSERT INTO prompt_definitions (id, organization_id, brand_id, name, prompt_template, category, intent, locale, is_active, variables, competitors, tags, notes, version, created_at, updated_at, created_by, updated_by, opt_version)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          prompt_template = EXCLUDED.prompt_template,
          category = EXCLUDED.category,
          intent = EXCLUDED.intent,
          locale = EXCLUDED.locale,
          is_active = EXCLUDED.is_active,
          variables = EXCLUDED.variables,
          competitors = EXCLUDED.competitors,
          tags = EXCLUDED.tags,
          notes = EXCLUDED.notes,
          version = EXCLUDED.version,
          updated_at = EXCLUDED.updated_at,
          updated_by = EXCLUDED.updated_by,
          opt_version = prompt_definitions.opt_version + 1;
      `;
      await this.pg.query(sql, [
        definition.id,
        definition.organizationId,
        definition.brandId,
        definition.name,
        definition.promptTemplate,
        definition.category,
        definition.intent,
        definition.locale,
        definition.isActive,
        JSON.stringify(definition.variables),
        definition.competitors,
        definition.tags,
        definition.notes || null,
        definition.version,
        definition.audit.createdAt,
        definition.audit.updatedAt,
        definition.audit.createdBy,
        definition.audit.updatedBy,
        definition.audit.version
      ]);
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.saveDefinition Error]: using memory fallback.", err);
    }
    db.promptDefinitions.set(definition.id, definition);
    return definition;
  }

  public async deleteDefinitionSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    try {
      const sql = `UPDATE prompt_definitions SET deleted_at = NOW(), updated_by = $1 WHERE id = $2 AND organization_id = $3;`;
      const res = await this.pg.query(sql, [deletedBy, id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return true;
      }
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.deleteDefinitionSoft Error]: using memory fallback.", err);
    }
    const item = db.promptDefinitions.get(id);
    if (!item || item.organizationId !== organizationId) return false;
    item.audit.deletedAt = new Date().toISOString();
    item.audit.updatedBy = deletedBy;
    item.audit.updatedAt = new Date().toISOString();
    return true;
  }

  // Schedules
  public async findScheduleByPromptId(organizationId: string, promptId: string): Promise<PromptSchedule | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM prompt_schedules WHERE prompt_id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
      const res = await this.pg.query(sql, [promptId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToSchedule(res.rows[0]);
      }
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.findScheduleByPromptId Error]: using memory fallback.", err);
    }
    for (const item of db.promptSchedules.values()) {
      if (item.promptId === promptId && item.organizationId === organizationId) {
        return item;
      }
    }
    return null;
  }

  public async findScheduleById(organizationId: string, id: string): Promise<PromptSchedule | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM prompt_schedules WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToSchedule(res.rows[0]);
      }
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.findScheduleById Error]: using memory fallback.", err);
    }
    const item = db.promptSchedules.get(id);
    if (!item || item.organizationId !== organizationId) return null;
    return item;
  }

  public async findAllSchedules(organizationId: string): Promise<PromptSchedule[]> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM prompt_schedules WHERE organization_id = $1 AND deleted_at IS NULL;`;
      const res = await this.pg.query(sql, [organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return res.rows.map(row => this.mapRowToSchedule(row));
      }
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.findAllSchedules Error]: using memory fallback.", err);
    }
    return Array.from(db.promptSchedules.values()).filter(
      p => p.organizationId === organizationId
    );
  }

  public async saveSchedule(schedule: PromptSchedule): Promise<PromptSchedule> {
    enforceTenantContext(schedule.organizationId);
    try {
      const sql = `
        INSERT INTO prompt_schedules (id, organization_id, prompt_id, enabled, cron_expression, timezone, next_execution_at, last_execution_at, status, failure_reason, schedule_version, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT (id) DO UPDATE SET
          enabled = EXCLUDED.enabled,
          cron_expression = EXCLUDED.cron_expression,
          timezone = EXCLUDED.timezone,
          next_execution_at = EXCLUDED.next_execution_at,
          last_execution_at = EXCLUDED.last_execution_at,
          status = EXCLUDED.status,
          failure_reason = EXCLUDED.failure_reason,
          schedule_version = EXCLUDED.schedule_version,
          updated_at = EXCLUDED.updated_at;
      `;
      await this.pg.query(sql, [
        schedule.id,
        schedule.organizationId,
        schedule.promptId,
        schedule.enabled,
        schedule.cronExpression,
        schedule.timezone,
        schedule.nextExecutionAt || null,
        schedule.lastExecutionAt || null,
        schedule.status,
        schedule.failureReason || null,
        schedule.scheduleVersion,
        schedule.createdAt,
        schedule.updatedAt
      ]);
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.saveSchedule Error]: using memory fallback.", err);
    }
    db.promptSchedules.set(schedule.id, schedule);
    return schedule;
  }

  // Executions
  public async findExecutionById(organizationId: string, id: string): Promise<PromptExecution | null> {
    enforceTenantContext(organizationId);
    const sql = `SELECT * FROM prompt_executions WHERE id = $1 AND organization_id = $2 LIMIT 1;`;
    const res = await this.pg.query(sql, [id, organizationId]);
    if (res.rowCount && res.rowCount > 0) return this.mapRowToExecution(res.rows[0]);
    return null;
  }

  public async findExecutionsByPromptId(organizationId: string, promptId: string, params?: QueryParams): Promise<PaginatedResult<PromptExecution>> {
    enforceTenantContext(organizationId);
    const sql = `SELECT * FROM prompt_executions WHERE prompt_id = $1 AND organization_id = $2 ORDER BY created_at DESC;`;
    const res = await this.pg.query(sql, [promptId, organizationId]);
    return paginateArray(res.rows.map(row => this.mapRowToExecution(row)), params);
  }

  public async saveExecution(execution: PromptExecution): Promise<PromptExecution> {
    enforceTenantContext(execution.organizationId);
    const sql = `
INSERT INTO prompt_executions (id, organization_id, prompt_id, prompt_version, resolved_prompt_text, variables_values, status, provider, model, model_version, response_text, latency_ms, error_message, attempts, max_attempts, scheduled_for, executed_at, created_at, updated_at, response_origin)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
      ON CONFLICT (id) DO UPDATE SET
        provider = EXCLUDED.provider,
        model = EXCLUDED.model,
        model_version = EXCLUDED.model_version,
        response_origin = EXCLUDED.response_origin,
        status = EXCLUDED.status,
        response_text = EXCLUDED.response_text,
        latency_ms = EXCLUDED.latency_ms,
        error_message = EXCLUDED.error_message,
        attempts = EXCLUDED.attempts,
        executed_at = EXCLUDED.executed_at,
        updated_at = EXCLUDED.updated_at;
    `;
    await this.pg.query(sql, [
      execution.id,
      execution.organizationId,
      execution.promptId,
      execution.promptVersion,
      execution.resolvedPromptText,
      JSON.stringify(execution.variablesValues),
      execution.status,
      execution.provider,
      execution.model,
      execution.modelVersion || null,
      execution.responseText || null,
      execution.latencyMs || null,
      execution.errorMessage || null,
      execution.attempts,
      execution.maxAttempts,
      execution.scheduledFor || null,
      execution.executedAt || null,
      execution.createdAt,
      execution.updatedAt,
      execution.responseOrigin || "unknown"
    ]);
    return execution;
  }

  // Position Observations
  public async findPositionsByExecutionId(organizationId: string, executionId: string): Promise<PositionObservation[]> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM position_observations WHERE source_execution_id = $1 AND organization_id = $2;`;
      const res = await this.pg.query(sql, [executionId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return res.rows.map(row => this.mapRowToPosition(row));
      }
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.findPositionsByExecutionId Error]: using memory fallback.", err);
    }
    return Array.from(db.positionObservations.values()).filter(
      p => p.sourceExecutionId === executionId && p.organizationId === organizationId
    );
  }

  public async savePosition(position: PositionObservation): Promise<PositionObservation> {
    enforceTenantContext(position.organizationId);
    try {
      const sql = `
        INSERT INTO position_observations (id, organization_id, source_execution_id, subject_entity_id, presence, numeric_position, evidence_excerpt, evidence_structure, confidence, analyzer_version, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (id) DO NOTHING;
      `;
      await this.pg.query(sql, [
        position.id,
        position.organizationId,
        position.sourceExecutionId,
        position.subjectEntityId,
        position.presence,
        position.numericPosition || null,
        position.evidenceExcerpt,
        position.evidenceStructure,
        position.confidence,
        position.analyzerVersion,
        position.createdAt
      ]);
    } catch (err) {
      console.warn("[PromptIntelligenceRepository.savePosition Error]: using memory fallback.", err);
    }
    db.positionObservations.set(position.id, position);
    return position;
  }
}

export class CitationIntelligenceRepository implements ICitationIntelligenceRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) { this.pg = pg || PostgresClient.getInstance(); }

  private mapRowToSource(row: Record<string, unknown>): CitationSource {
    const metadata = typeof row.metadata === "string" ? JSON.parse(row.metadata) as Record<string, unknown> : ((row.metadata as Record<string, unknown> | null) || {});
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      domain: row.domain as string,
      canonicalUrl: row.url as string,
      classification: (metadata.classification as CitationSource["classification"]) || "unknown",
      qualityScore: typeof metadata.qualityScore === "number" ? metadata.qualityScore : 0,
      authorityScore: row.authority_score as number,
      firstSeenAt: (metadata.firstSeenAt as string) || row.created_at as string,
      lastSeenAt: (metadata.lastSeenAt as string) || row.updated_at as string,
      occurrenceCount: typeof metadata.occurrenceCount === "number" ? metadata.occurrenceCount : 0,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  }

  private mapRowToOccurrence(row: Record<string, unknown>): CitationOccurrence {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      sourceId: row.source_id as string,
      executionId: row.execution_id as string,
      engineId: row.engine_id as string,
      promptText: row.prompt_text as string,
      citationPosition: row.citation_position as number,
      excerptText: (row.excerpt_text as string) || undefined,
      sentimentScore: row.sentiment_score as number,
      isBrandMentioned: row.is_brand_mentioned as boolean,
      occurredAt: row.occurred_at as string,
      createdAt: row.created_at as string,
    };
  }

  public async findSourceById(organizationId: string, id: string): Promise<CitationSource | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query("SELECT * FROM citation_sources WHERE id = $1 AND organization_id = $2 LIMIT 1;", [id, organizationId]);
    return result.rowCount ? this.mapRowToSource(result.rows[0]) : null;
  }

  public async findSourceByUrl(organizationId: string, url: string): Promise<CitationSource | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query("SELECT * FROM citation_sources WHERE url = $1 AND organization_id = $2 LIMIT 1;", [url, organizationId]);
    return result.rowCount ? this.mapRowToSource(result.rows[0]) : null;
  }

  public async findSourceIdsByDomain(organizationId: string, domain: string): Promise<string[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT id FROM citation_sources WHERE organization_id = $1 AND (" +
      "domain = $2 OR right(domain, length($2) + 1) = '.' || $2 " +
      "OR right($2, length(domain) + 1) = '.' || domain);",
      [organizationId, domain],
    );
    return result.rows.map(row => row.id as string);
  }

  public async findSources(organizationId: string, params?: QueryParams): Promise<PaginatedResult<CitationSource>> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query("SELECT * FROM citation_sources WHERE organization_id = $1 ORDER BY created_at DESC, id ASC;", [organizationId]);
    return paginateArray(result.rows.map(row => this.mapRowToSource(row)), params);
  }

  public async saveSource(source: CitationSource): Promise<CitationSource> {
    enforceTenantContext(source.organizationId);
    if (!source.canonicalUrl) throw new Error("Citation source persistence requires a canonical URL.");
    const metadata = { classification: source.classification, qualityScore: source.qualityScore, firstSeenAt: source.firstSeenAt, lastSeenAt: source.lastSeenAt, occurrenceCount: source.occurrenceCount };
    const result = await this.pg.query(
      `INSERT INTO citation_sources (id, organization_id, url, domain, authority_score, metadata, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
       ON CONFLICT (organization_id, url) DO UPDATE SET
         domain = EXCLUDED.domain,
         authority_score = EXCLUDED.authority_score,
         metadata = EXCLUDED.metadata || jsonb_build_object('occurrenceCount', COALESCE(citation_sources.metadata->'occurrenceCount', '0'::jsonb)),
         updated_at = EXCLUDED.updated_at
       RETURNING *;`,
      [source.id, source.organizationId, source.canonicalUrl, source.domain, source.authorityScore, JSON.stringify(metadata), source.createdAt, source.updatedAt],
    );
    if (!result.rowCount) throw new Error("Citation source persistence returned no row.");
    return this.mapRowToSource(result.rows[0]);
  }


  public async findOccurrencesBySourceId(organizationId: string, sourceId: string): Promise<CitationOccurrence[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query("SELECT * FROM citation_occurrences WHERE source_id = $1 AND organization_id = $2 ORDER BY occurred_at DESC, citation_position ASC;", [sourceId, organizationId]);
    return result.rows.map(row => this.mapRowToOccurrence(row));
  }

  public async findOccurrencesByExecutionId(organizationId: string, executionId: string): Promise<CitationOccurrence[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query("SELECT * FROM citation_occurrences WHERE execution_id = $1 AND organization_id = $2 ORDER BY citation_position ASC;", [executionId, organizationId]);
    return result.rows.map(row => this.mapRowToOccurrence(row));
  }

  public async findAllOccurrences(organizationId: string): Promise<CitationOccurrence[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query("SELECT * FROM citation_occurrences WHERE organization_id = $1 ORDER BY occurred_at DESC, citation_position ASC;", [organizationId]);
    return result.rows.map(row => this.mapRowToOccurrence(row));
  }

  public async saveOccurrence(occurrence: CitationOccurrence): Promise<CitationOccurrence | null> {
    enforceTenantContext(occurrence.organizationId);
    const result = await this.pg.query(
      `WITH inserted AS (
         INSERT INTO citation_occurrences (id, organization_id, source_id, execution_id, engine_id, prompt_text, citation_position, excerpt_text, sentiment_score, is_brand_mentioned, occurred_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (organization_id, execution_id, citation_position) DO NOTHING
         RETURNING *
       ), updated_source AS (
         UPDATE citation_sources AS source
         SET metadata = jsonb_set(
           jsonb_set(COALESCE(source.metadata, '{}'::jsonb), '{occurrenceCount}', to_jsonb(COALESCE(NULLIF(source.metadata->>'occurrenceCount', '')::integer, 0) + 1), true),
           '{lastSeenAt}', to_jsonb($12::text), true
         ), updated_at = $12
         FROM inserted
         WHERE source.id = inserted.source_id AND source.organization_id = inserted.organization_id
         RETURNING source.id
       )
       SELECT * FROM inserted;`,
      [occurrence.id, occurrence.organizationId, occurrence.sourceId, occurrence.executionId, occurrence.engineId, occurrence.promptText, occurrence.citationPosition, occurrence.excerptText || null, occurrence.sentimentScore, occurrence.isBrandMentioned, occurrence.occurredAt, occurrence.createdAt],
    );
    return result.rowCount ? this.mapRowToOccurrence(result.rows[0]) : null;
  }
}

export class BrandIntelligenceRepository implements IBrandIntelligenceRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  private mapRowToAssociation(row: Record<string, unknown>): BrandAssociation {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      brandId: row.brand_id as string,
      entityName: row.entity_name as string,
      relationshipType: row.relationship_type as string,
      occurrenceCount: row.occurrence_count as number,
      firstSeenAt: row.first_seen_at as string,
      lastSeenAt: row.last_seen_at as string,
      supportingContext: row.supporting_context as string,
      confidence: row.confidence as number,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string
    };
  }

  private mapRowToRecommendation(row: Record<string, unknown>): RecommendationObservation {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      brandId: row.brand_id as string,
      executionId: (row.execution_id as string) || undefined,
      promptId: (row.prompt_id as string) || undefined,
      observationId: row.observation_id as string,
      recommendationStatus: row.recommendation_status as RecommendationObservation["recommendationStatus"],
      position: (row.position as number) || undefined,
      evidenceExcerpt: row.evidence_excerpt as string,
      createdAt: row.created_at as string
    };
  }

  public async findAssociationById(organizationId: string, id: string): Promise<BrandAssociation | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM brand_associations WHERE id = $1 AND organization_id = $2 LIMIT 1;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToAssociation(res.rows[0]);
      }
    } catch (err) {
      console.warn("[BrandIntelligenceRepository.findAssociationById Error]: using memory fallback.", err);
    }
    const item = db.brandAssociations.get(id);
    if (!item || item.organizationId !== organizationId) return null;
    return item;
  }

  public async findAssociationByEntity(organizationId: string, brandId: string, entityName: string, relType: string): Promise<BrandAssociation | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM brand_associations WHERE LOWER(entity_name) = LOWER($1) AND relationship_type = $2 AND brand_id = $3 AND organization_id = $4 LIMIT 1;`;
      const res = await this.pg.query(sql, [entityName, relType, brandId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToAssociation(res.rows[0]);
      }
    } catch (err) {
      console.warn("[BrandIntelligenceRepository.findAssociationByEntity Error]: using memory fallback.", err);
    }
    for (const item of db.brandAssociations.values()) {
      if (
        item.entityName.toLowerCase() === entityName.toLowerCase() &&
        item.relationshipType === relType &&
        item.brandId === brandId &&
        item.organizationId === organizationId
      ) {
        return item;
      }
    }
    return null;
  }

  public async findAssociationsByBrandId(organizationId: string, brandId: string): Promise<BrandAssociation[]> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM brand_associations WHERE brand_id = $1 AND organization_id = $2 ORDER BY occurrence_count DESC;`;
      const res = await this.pg.query(sql, [brandId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return res.rows.map(row => this.mapRowToAssociation(row));
      }
    } catch (err) {
      console.warn("[BrandIntelligenceRepository.findAssociationsByBrandId Error]: using memory fallback.", err);
    }
    return Array.from(db.brandAssociations.values()).filter(
      p => p.brandId === brandId && p.organizationId === organizationId
    ).sort((a, b) => b.occurrenceCount - a.occurrenceCount);
  }

  public async saveAssociation(association: BrandAssociation): Promise<BrandAssociation> {
    enforceTenantContext(association.organizationId);
    try {
      const sql = `
        INSERT INTO brand_associations (id, organization_id, brand_id, entity_name, relationship_type, occurrence_count, first_seen_at, last_seen_at, supporting_context, confidence, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (organization_id, brand_id, entity_name, relationship_type) DO UPDATE SET
          occurrence_count = EXCLUDED.occurrence_count,
          last_seen_at = EXCLUDED.last_seen_at,
          supporting_context = EXCLUDED.supporting_context,
          confidence = EXCLUDED.confidence,
          updated_at = EXCLUDED.updated_at;
      `;
      await this.pg.query(sql, [
        association.id,
        association.organizationId,
        association.brandId,
        association.entityName,
        association.relationshipType,
        association.occurrenceCount,
        association.firstSeenAt,
        association.lastSeenAt,
        association.supportingContext,
        association.confidence,
        association.createdAt,
        association.updatedAt
      ]);
    } catch (err) {
      console.warn("[BrandIntelligenceRepository.saveAssociation Error]: using memory fallback.", err);
    }
    db.brandAssociations.set(association.id, association);
    return association;
  }

  // Recommendations
  public async findRecommendationByObservationId(organizationId: string, brandId: string, observationId: string): Promise<RecommendationObservation | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM recommendation_observations WHERE observation_id = $1 AND brand_id = $2 AND organization_id = $3 LIMIT 1;`;
      const res = await this.pg.query(sql, [observationId, brandId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToRecommendation(res.rows[0]);
      }
    } catch (err) {
      console.warn("[BrandIntelligenceRepository.findRecommendationByObservationId Error]: using memory fallback.", err);
    }
    for (const item of db.recommendationObservations.values()) {
      if (item.observationId === observationId && item.brandId === brandId && item.organizationId === organizationId) {
        return item;
      }
    }
    return null;
  }

  public async findRecommendationsByBrandId(organizationId: string, brandId: string): Promise<RecommendationObservation[]> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM recommendation_observations WHERE brand_id = $1 AND organization_id = $2 ORDER BY created_at DESC;`;
      const res = await this.pg.query(sql, [brandId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return res.rows.map(row => this.mapRowToRecommendation(row));
      }
    } catch (err) {
      console.warn("[BrandIntelligenceRepository.findRecommendationsByBrandId Error]: using memory fallback.", err);
    }
    return Array.from(db.recommendationObservations.values()).filter(
      p => p.brandId === brandId && p.organizationId === organizationId
    ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public async saveRecommendationObservation(rec: RecommendationObservation): Promise<RecommendationObservation> {
    enforceTenantContext(rec.organizationId);
    try {
      const sql = `
        INSERT INTO recommendation_observations (id, organization_id, brand_id, execution_id, prompt_id, observation_id, recommendation_status, position, evidence_excerpt, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (organization_id, brand_id, observation_id) DO UPDATE SET
          recommendation_status = EXCLUDED.recommendation_status,
          position = EXCLUDED.position,
          evidence_excerpt = EXCLUDED.evidence_excerpt;
      `;
      await this.pg.query(sql, [
        rec.id,
        rec.organizationId,
        rec.brandId,
        rec.executionId || null,
        rec.promptId || null,
        rec.observationId,
        rec.recommendationStatus,
        rec.position || null,
        rec.evidenceExcerpt,
        rec.createdAt
      ]);
    } catch (err) {
      console.warn("[BrandIntelligenceRepository.saveRecommendationObservation Error]: using memory fallback.", err);
    }
    db.recommendationObservations.set(rec.id, rec);
    return rec;
  }
}


function databaseTimestamp(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (value instanceof Date) return value.toISOString();
  const valueAsString = String(value);
  const parsed = new Date(valueAsString);
  return Number.isNaN(parsed.getTime()) ? valueAsString : parsed.toISOString();
}

function databaseAudit(row: Record<string, unknown>): AuditMetadata {
  return {
    createdAt: databaseTimestamp(row.created_at) ?? "",
    updatedAt: databaseTimestamp(row.updated_at) ?? "",
    createdBy: typeof row.created_by === "string" ? row.created_by : "system",
    updatedBy: typeof row.updated_by === "string" ? row.updated_by : "system",
    deletedAt: databaseTimestamp(row.deleted_at),
    version: Number(row.version ?? 1)
  };
}

function normalizePageComparisonUrl(value: string, base?: string): string | null {
  try {
    const url = base ? new URL(value, base) : new URL(value);
    url.hash = "";
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    return url.toString();
  } catch {
    return null;
  }
}

function derivePageIndexability(input: {
  httpStatus: number;
  normalizedUrl: string;
  canonicalUrl?: string;
  robotsDirectives: string[];
}): Page["indexability"] {
  if (!Number.isFinite(input.httpStatus) || input.httpStatus < 200 || input.httpStatus >= 300) {
    return "non_200_status";
  }
  const directives = input.robotsDirectives.join(" ").toLowerCase();
  if (/(^|[\s,])(?:noindex|none)(?=$|[\s,])/.test(directives)) return "noindex";
  if (input.canonicalUrl) {
    const pageUrl = normalizePageComparisonUrl(input.normalizedUrl);
    const canonicalUrl = normalizePageComparisonUrl(input.canonicalUrl, input.normalizedUrl);
    if (pageUrl && canonicalUrl && pageUrl !== canonicalUrl) return "canonical_mismatch";
  }
  // No robots.txt allow/deny decision is persisted by the canonical Page schema.
  return "undetermined";
}

function mapWebsiteRow(row: Record<string, unknown>): Website {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    domain: String(row.domain),
    normalizedUrl: String(row.normalized_url),
    status: typeof row.status === "string" ? row.status : "active",
    cmsType: typeof row.cms_type === "string" ? row.cms_type : undefined,
    lastCrawledAt: databaseTimestamp(row.last_crawled_at),
    lastAnalyzedAt: databaseTimestamp(row.last_analyzed_at),
    audit: databaseAudit(row)
  };
}

function mapPageRow(row: Record<string, unknown>): Page {
  const httpStatus = Number(row.http_status ?? 200);
  const metaDescription = typeof row.meta_description === "string" ? row.meta_description : undefined;
  const canonicalUrl = typeof row.canonical_url === "string" ? row.canonical_url : undefined;
  const robotsDirectives = Array.isArray(row.robots_directives)
    ? row.robots_directives.map((directive) => String(directive))
    : [];
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    websiteId: String(row.website_id),
    url: String(row.url),
    normalizedUrl: String(row.normalized_url),
    path: String(row.path),
    statusCode: httpStatus,
    httpStatus,
    indexability: derivePageIndexability({
      httpStatus,
      normalizedUrl: String(row.normalized_url),
      canonicalUrl,
      robotsDirectives
    }),
    title: typeof row.title === "string" ? row.title : undefined,
    description: metaDescription,
    metaDescription,
    contentType: typeof row.content_type === "string" ? row.content_type : undefined,
    contentHash: typeof row.content_hash === "string" ? row.content_hash : undefined,
    wordCount: Number(row.word_count ?? 0),
    canonicalUrl,
    robotsDirectives,
    inlinkCount: Number(row.inlink_count ?? 0),
    outlinkCount: Number(row.outlink_count ?? 0),
    lastCrawledAt: databaseTimestamp(row.last_crawled_at),
    audit: databaseAudit(row)
  };
}

function mapKeywordRow(row: Record<string, unknown>): Keyword {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    name: String(row.normalized_term),
    displayName: String(row.term),
    language: typeof row.language === "string" ? row.language : "en",
    intent: typeof row.intent === "string" ? row.intent : undefined,
    audit: databaseAudit(row)
  };
}

function mapTopicRow(row: Record<string, unknown>): Topic {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    name: String(row.name),
    description: typeof row.description === "string" ? row.description : undefined,
    language: typeof row.language === "string" ? row.language : "en",
    parentTopicId: typeof row.parent_topic_id === "string" ? row.parent_topic_id : undefined,
    audit: databaseAudit(row)
  };
}

function validatePageIndexabilityInput(page: Page, httpStatus: number, canonicalUrl?: string | null): void {
  if (page.indexability === "blocked_by_robots") {
    throw new Error(
      "Cannot persist blocked_by_robots: the canonical pages schema does not store robots.txt access decisions."
    );
  }
  if (page.indexability === "canonical_mismatch") {
    const pageUrl = normalizePageComparisonUrl(page.normalizedUrl);
    const canonical = canonicalUrl
      ? normalizePageComparisonUrl(canonicalUrl, page.normalizedUrl)
      : null;
    if (!canonical || !pageUrl || canonical === pageUrl) {
      throw new Error("Cannot persist canonical_mismatch without a canonicalUrl that demonstrates the mismatch.");
    }
  }
  if (page.indexability === "non_200_status" && httpStatus >= 200 && httpStatus < 300) {
    throw new Error("Cannot persist non_200_status with a successful HTTP status.");
  }
  if (
    page.indexability === "noindex" &&
    !/(^|[\s,])(?:noindex|none)(?=$|[\s,])/i.test((page.robotsDirectives ?? []).join(" "))
  ) {
    throw new Error("Cannot persist noindex without explicit robotsDirectives containing noindex or none.");
  }
}

export class WebsiteRepository implements IWebsiteRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async findById(organizationId: string, id: string): Promise<Website | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM websites WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;",
      [id, organizationId]
    );
    return result.rows[0] ? mapWebsiteRow(result.rows[0]) : null;
  }

  public async findByDomain(organizationId: string, domain: string): Promise<Website | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM websites WHERE domain = $1 AND organization_id = $2 " +
      "AND deleted_at IS NULL ORDER BY created_at ASC, id ASC LIMIT 1;",
      [domain, organizationId]
    );
    return result.rows[0] ? mapWebsiteRow(result.rows[0]) : null;
  }

  /**
   * Returns the single permanent Website slot for a Workspace.
   * includeDeleted=true is required by flows that must distinguish an unused
   * slot from a soft-deleted Website that still occupies the unique key.
   */
  public async findByOrganizationId(
    organizationId: string,
    includeDeleted = false
  ): Promise<Website | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM websites WHERE organization_id = $1 " +
      "AND ($2::boolean OR deleted_at IS NULL) ORDER BY created_at ASC, id ASC LIMIT 1;",
      [organizationId, includeDeleted]
    );
    return result.rows[0] ? mapWebsiteRow(result.rows[0]) : null;
  }

  public async save(website: Website): Promise<Website> {
    enforceTenantContext(website.organizationId);
    const result = await this.pg.query(
      "INSERT INTO websites (" +
      "id, organization_id, domain, normalized_url, status, cms_type, " +
      "last_crawled_at, last_analyzed_at, created_at, updated_at, created_by, updated_by, version" +
      ") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) " +
      "ON CONFLICT (organization_id) " +
      "DO UPDATE SET normalized_url = EXCLUDED.normalized_url, status = EXCLUDED.status, " +
      "cms_type = EXCLUDED.cms_type, last_crawled_at = EXCLUDED.last_crawled_at, " +
      "last_analyzed_at = EXCLUDED.last_analyzed_at, updated_at = EXCLUDED.updated_at, " +
      "updated_by = EXCLUDED.updated_by, version = websites.version + 1 " +
      "WHERE websites.deleted_at IS NULL AND websites.domain = EXCLUDED.domain RETURNING *;",
      [
        website.id, website.organizationId, website.domain, website.normalizedUrl,
        website.status, website.cmsType ?? null, website.lastCrawledAt ?? null,
        website.lastAnalyzedAt ?? null, website.audit.createdAt, website.audit.updatedAt,
        website.audit.createdBy, website.audit.updatedBy, website.audit.version
      ]
    );
    if (!result.rows[0]) throw new Error("Website save did not return the persisted Workspace-owned Website.");
    return mapWebsiteRow(result.rows[0]);
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "UPDATE websites SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1, version = version + 1 " +
      "WHERE id = $2 AND organization_id = $3 AND deleted_at IS NULL RETURNING id;",
      [deletedBy, id, organizationId]
    );
    return result.rows.length > 0;
  }
}

export class PageRepository implements IPageRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async findById(organizationId: string, id: string): Promise<Page | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT p.* FROM pages p INNER JOIN websites w ON w.id = p.website_id " +
      "AND w.organization_id = p.organization_id AND w.deleted_at IS NULL " +
      "WHERE p.id = $1 AND p.organization_id = $2 AND p.deleted_at IS NULL LIMIT 1;",
      [id, organizationId]
    );
    return result.rows[0] ? mapPageRow(result.rows[0]) : null;
  }

  public async findByWebsiteId(
    organizationId: string,
    websiteId: string,
    params?: QueryParams
  ): Promise<PaginatedResult<Page>> {
    enforceTenantContext(organizationId);
    const includeDeleted = Boolean(params?.includeDeleted);
    const limit = Math.max(1, Math.floor(params?.limit || 50));
    const offset = Math.max(0, Math.floor(params?.offset || 0));
    const ownershipJoin = "FROM pages p INNER JOIN websites w ON w.id = p.website_id " +
      "AND w.organization_id = p.organization_id AND w.deleted_at IS NULL " +
      "WHERE p.website_id = $1 AND p.organization_id = $2 " +
      "AND ($3::boolean OR p.deleted_at IS NULL)";
    const [countResult, pageResult] = await Promise.all([
      this.pg.query(
        "SELECT COUNT(*)::int AS total_count " + ownershipJoin + ";",
        [websiteId, organizationId, includeDeleted]
      ),
      this.pg.query(
        "SELECT p.* " + ownershipJoin + " ORDER BY p.created_at ASC, p.id ASC LIMIT $4 OFFSET $5;",
        [websiteId, organizationId, includeDeleted, limit, offset]
      )
    ]);
    return {
      data: pageResult.rows.map((row) => mapPageRow(row)),
      totalCount: Number(countResult.rows[0]?.total_count ?? 0),
      limit,
      offset
    };
  }

  public async findByNormalizedUrl(
    organizationId: string,
    websiteId: string,
    normalizedUrl: string
  ): Promise<Page | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT p.* FROM pages p INNER JOIN websites w ON w.id = p.website_id " +
      "AND w.organization_id = p.organization_id AND w.deleted_at IS NULL " +
      "WHERE p.website_id = $1 AND p.normalized_url = $2 AND p.organization_id = $3 " +
      "AND p.deleted_at IS NULL LIMIT 1;",
      [websiteId, normalizedUrl, organizationId]
    );
    return result.rows[0] ? mapPageRow(result.rows[0]) : null;
  }

  public async save(page: Page): Promise<Page> {
    enforceTenantContext(page.organizationId);
    const httpStatus = page.httpStatus ?? page.statusCode ?? 200;
    const canonicalUrl = page.canonicalUrl ?? null;
    const metaDescription = page.metaDescription ?? page.description ?? null;
    const robotsDirectives = page.robotsDirectives ?? [];
    validatePageIndexabilityInput(page, httpStatus, canonicalUrl);

    const result = await this.pg.query(
      "WITH owned_website AS (SELECT id FROM websites " +
      "WHERE id = $3 AND organization_id = $2 AND deleted_at IS NULL) " +
      "INSERT INTO pages (" +
      "id, organization_id, website_id, url, normalized_url, path, title, meta_description, " +
      "http_status, content_type, content_hash, word_count, canonical_url, robots_directives, " +
      "inlink_count, outlink_count, last_crawled_at, created_at, updated_at, created_by, updated_by, version" +
      ") SELECT $1, $2, owned_website.id, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, " +
      "$15, $16, $17, $18, $19, $20, $21, $22 FROM owned_website " +
      "ON CONFLICT (organization_id, normalized_url) WHERE deleted_at IS NULL " +
      "DO UPDATE SET url = EXCLUDED.url, path = EXCLUDED.path, title = EXCLUDED.title, " +
      "meta_description = EXCLUDED.meta_description, http_status = EXCLUDED.http_status, " +
      "content_type = EXCLUDED.content_type, content_hash = EXCLUDED.content_hash, " +
      "word_count = EXCLUDED.word_count, canonical_url = EXCLUDED.canonical_url, " +
      "robots_directives = EXCLUDED.robots_directives, inlink_count = EXCLUDED.inlink_count, " +
      "outlink_count = EXCLUDED.outlink_count, last_crawled_at = EXCLUDED.last_crawled_at, " +
      "updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by, " +
      "version = pages.version + 1 WHERE pages.website_id = EXCLUDED.website_id RETURNING pages.*;",
      [
        page.id, page.organizationId, page.websiteId, page.url, page.normalizedUrl, page.path,
        page.title ?? null, metaDescription, httpStatus, page.contentType ?? null,
        page.contentHash ?? null, page.wordCount ?? 0, canonicalUrl, robotsDirectives,
        page.inlinkCount ?? 0, page.outlinkCount ?? 0, page.lastCrawledAt ?? null,
        page.audit.createdAt, page.audit.updatedAt, page.audit.createdBy, page.audit.updatedBy,
        page.audit.version
      ]
    );
    if (result.rows[0]) return mapPageRow(result.rows[0]);

    const websiteResult = await this.pg.query(
      "SELECT id FROM websites WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;",
      [page.websiteId, page.organizationId]
    );
    if (!websiteResult.rows[0]) {
      throw new Error("Cannot save Page: the target Website is not present in the same Workspace.");
    }
    const conflictingPage = await this.pg.query(
      "SELECT website_id FROM pages WHERE organization_id = $1 AND normalized_url = $2 " +
      "AND deleted_at IS NULL LIMIT 1;",
      [page.organizationId, page.normalizedUrl]
    );
    if (conflictingPage.rows[0] && conflictingPage.rows[0].website_id !== page.websiteId) {
      throw new Error("Cannot save Page: this normalized URL is already owned by another Website in the Workspace.");
    }
    throw new Error("Page save did not return the persisted Workspace- and Website-owned Page.");
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "UPDATE pages SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1, version = version + 1 " +
      "WHERE id = $2 AND organization_id = $3 AND deleted_at IS NULL RETURNING id;",
      [deletedBy, id, organizationId]
    );
    return result.rows.length > 0;
  }

  // Keyword and Topic associations use PostgreSQL as their sole source of truth.
  public async linkKeyword(organizationId: string, pageId: string, keywordId: string): Promise<void> {
    enforceTenantContext(organizationId);
    await this.pg.query(
      "INSERT INTO pages_keywords (organization_id, page_id, keyword_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING;",
      [organizationId, pageId, keywordId]
    );
  }

  public async linkTopic(organizationId: string, pageId: string, topicId: string): Promise<void> {
    enforceTenantContext(organizationId);
    await this.pg.query(
      "INSERT INTO pages_topics (organization_id, page_id, topic_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING;",
      [organizationId, pageId, topicId]
    );
  }

  public async linkEntity(organizationId: string, pageId: string, entityId: string): Promise<void> {
    enforceTenantContext(organizationId);
    await this.pg.query(
      "INSERT INTO pages_entities (organization_id, page_id, entity_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING;",
      [organizationId, pageId, entityId]
    );
  }

  public async getLinkedKeywords(organizationId: string, pageId: string): Promise<Keyword[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT k.* FROM keywords k INNER JOIN pages_keywords pk ON k.id = pk.keyword_id " +
      "AND k.organization_id = pk.organization_id " +
      "WHERE pk.page_id = $1 AND pk.organization_id = $2 AND k.deleted_at IS NULL;",
      [pageId, organizationId]
    );
    return result.rows.map((row) => mapKeywordRow(row));
  }

  public async getLinkedTopics(organizationId: string, pageId: string): Promise<Topic[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT t.* FROM topics t INNER JOIN pages_topics pt ON t.id = pt.topic_id " +
      "AND t.organization_id = pt.organization_id " +
      "WHERE pt.page_id = $1 AND pt.organization_id = $2 AND t.deleted_at IS NULL;",
      [pageId, organizationId]
    );
    return result.rows.map((row) => mapTopicRow(row));
  }

  public async getLinkedEntities(organizationId: string, pageId: string): Promise<Entity[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT e.* FROM entities e INNER JOIN pages_entities pe ON e.id = pe.entity_id AND e.organization_id = pe.organization_id " +
      "WHERE pe.page_id = $1 AND pe.organization_id = $2 AND e.deleted_at IS NULL ORDER BY e.name ASC, e.id ASC;",
      [pageId, organizationId]
    );
    return result.rows.map(mapEntityRow);
  }
}
export class KeywordRepository implements IKeywordRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async findById(organizationId: string, id: string): Promise<Keyword | null> {
    enforceTenantContext(organizationId);
    const sql = `SELECT * FROM keywords WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
    await this.pg.query(sql, [id, organizationId]);

    const item = db.keywords.get(id);
    if (!item || item.organizationId !== organizationId || item.audit.deletedAt) return null;
    return item;
  }

  public async findByName(organizationId: string, name: string): Promise<Keyword | null> {
    enforceTenantContext(organizationId);
    const sql = `SELECT * FROM keywords WHERE name = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
    await this.pg.query(sql, [name, organizationId]);

    for (const item of db.keywords.values()) {
      if (item.name === name && item.organizationId === organizationId && !item.audit.deletedAt) {
        return item;
      }
    }
    return null;
  }

  public async save(keyword: Keyword): Promise<Keyword> {
    enforceTenantContext(keyword.organizationId);
    const sql = `
      INSERT INTO keywords (id, organization_id, name, display_name, language, intent, created_at, updated_at, created_by, updated_by, version)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (organization_id, name) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        intent = EXCLUDED.intent,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by,
        version = keywords.version + 1;
    `;
    await this.pg.query(sql, [
      keyword.id,
      keyword.organizationId,
      keyword.name,
      keyword.displayName,
      keyword.language,
      keyword.intent || null,
      keyword.audit.createdAt,
      keyword.audit.updatedAt,
      keyword.audit.createdBy,
      keyword.audit.updatedBy,
      keyword.audit.version
    ]);

    db.keywords.set(keyword.id, keyword);
    return keyword;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const sql = `UPDATE keywords SET deleted_at = NOW(), updated_by = $1 WHERE id = $2 AND organization_id = $3;`;
    await this.pg.query(sql, [deletedBy, id, organizationId]);

    const item = db.keywords.get(id);
    if (!item || item.organizationId !== organizationId) return false;
    item.audit.deletedAt = new Date().toISOString();
    item.audit.updatedBy = deletedBy;
    item.audit.updatedAt = new Date().toISOString();
    return true;
  }

  public async linkTopic(organizationId: string, keywordId: string, topicId: string): Promise<void> {
    enforceTenantContext(organizationId);
    const sql = `INSERT INTO keywords_topics (organization_id, keyword_id, topic_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING;`;
    await this.pg.query(sql, [organizationId, keywordId, topicId]);

    const exists = db.keywordsTopics.some(link => link.keywordId === keywordId && link.topicId === topicId);
    if (!exists) {
      db.keywordsTopics.push({ organizationId, keywordId, topicId });
    }
  }

  public async getLinkedTopics(organizationId: string, keywordId: string): Promise<Topic[]> {
    enforceTenantContext(organizationId);
    const sql = `
      SELECT t.* FROM topics t
      INNER JOIN keywords_topics kt ON t.id = kt.topic_id
      WHERE kt.keyword_id = $1 AND kt.organization_id = $2 AND t.deleted_at IS NULL;
    `;
    await this.pg.query(sql, [keywordId, organizationId]);

    const topicIds = db.keywordsTopics.filter(link => link.keywordId === keywordId && link.organizationId === organizationId).map(link => link.topicId);
    return Array.from(db.topics.values()).filter(t => topicIds.includes(t.id) && t.organizationId === organizationId && !t.audit.deletedAt);
  }
}

export class TopicRepository implements ITopicRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async findById(organizationId: string, id: string): Promise<Topic | null> {
    enforceTenantContext(organizationId);
    const sql = `SELECT * FROM topics WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
    await this.pg.query(sql, [id, organizationId]);

    const item = db.topics.get(id);
    if (!item || item.organizationId !== organizationId || item.audit.deletedAt) return null;
    return item;
  }

  public async findByName(organizationId: string, name: string): Promise<Topic | null> {
    enforceTenantContext(organizationId);
    const sql = `SELECT * FROM topics WHERE name = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
    await this.pg.query(sql, [name, organizationId]);

    for (const item of db.topics.values()) {
      if (item.name === name && item.organizationId === organizationId && !item.audit.deletedAt) {
        return item;
      }
    }
    return null;
  }

  public async save(topic: Topic): Promise<Topic> {
    enforceTenantContext(topic.organizationId);
    const sql = `
      INSERT INTO topics (id, organization_id, name, description, language, parent_topic_id, created_at, updated_at, created_by, updated_by, version)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (organization_id, name) DO UPDATE SET
        description = EXCLUDED.description,
        parent_topic_id = EXCLUDED.parent_topic_id,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by,
        version = topics.version + 1;
    `;
    await this.pg.query(sql, [
      topic.id,
      topic.organizationId,
      topic.name,
      topic.description || null,
      topic.language,
      topic.parentTopicId || null,
      topic.audit.createdAt,
      topic.audit.updatedAt,
      topic.audit.createdBy,
      topic.audit.updatedBy,
      topic.audit.version
    ]);

    db.topics.set(topic.id, topic);
    return topic;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const sql = `UPDATE topics SET deleted_at = NOW(), updated_by = $1 WHERE id = $2 AND organization_id = $3;`;
    await this.pg.query(sql, [deletedBy, id, organizationId]);

    const item = db.topics.get(id);
    if (!item || item.organizationId !== organizationId) return false;
    item.audit.deletedAt = new Date().toISOString();
    item.audit.updatedBy = deletedBy;
    item.audit.updatedAt = new Date().toISOString();
    return true;
  }

  public async linkEntity(organizationId: string, topicId: string, entityId: string): Promise<void> {
    enforceTenantContext(organizationId);
    const sql = `INSERT INTO topics_entities (organization_id, topic_id, entity_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING;`;
    await this.pg.query(sql, [organizationId, topicId, entityId]);

    const exists = db.topicsEntities.some(link => link.topicId === topicId && link.entityId === entityId);
    if (!exists) {
      db.topicsEntities.push({ organizationId, topicId, entityId });
    }
  }

  public async getLinkedEntities(organizationId: string, topicId: string): Promise<Entity[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      `SELECT e.* FROM entities e
       INNER JOIN topics_entities te ON e.id = te.entity_id AND e.organization_id = te.organization_id
       WHERE te.topic_id = $1 AND te.organization_id = $2 AND e.deleted_at IS NULL
       ORDER BY e.name ASC, e.id ASC;`,
      [topicId, organizationId]
    );
    return result.rows.map(mapEntityRow);
  }
}

export class CompetitorRepository implements ICompetitorRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  private mapRowToCompetitor(row: Record<string, unknown>): Competitor {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      name: row.name as string,
      domain: row.domain as string,
      status: row.status as Competitor["status"],
      brandName: (row.brand_name as string) || undefined,
      classification: row.classification as Competitor["classification"],
      discoverySource: (row.discovery_source as string) || undefined,
      discoveryEvidence: typeof row.discovery_evidence === "string" ? JSON.parse(row.discovery_evidence) : ((row.discovery_evidence as Competitor["discoveryEvidence"]) || undefined),
      confidence: row.confidence !== null && row.confidence !== undefined ? Number(row.confidence) : undefined,
      firstDiscoveredAt: row.first_discovered_at as string,
      lastObservedAt: row.last_observed_at as string,
      lastMonitoredAt: (row.last_monitored_at as string) || undefined,
      monitoringStatus: row.monitoring_status as Competitor["monitoringStatus"],
      notesMetadata: typeof row.notes_metadata === "string" ? JSON.parse(row.notes_metadata) : ((row.notes_metadata as Record<string, unknown>) || undefined),
      audit: {
        createdAt: row.created_at as string,
        updatedAt: row.updated_at as string,
        createdBy: row.created_by as string,
        updatedBy: row.updated_by as string,
        deletedAt: (row.deleted_at as string) || undefined,
        version: row.version as number
      }
    };
  }

  private mapRowToCompetitorChange(row: Record<string, unknown>): CompetitorChange {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      competitorId: row.competitor_id as string,
      changedField: row.changed_field as string,
      previousValue: row.previous_value as string,
      newValue: row.new_value as string,
      changeType: row.change_type as string,
      observedAt: row.observed_at as string,
      createdAt: row.created_at as string
    };
  }

  public async findById(organizationId: string, id: string): Promise<Competitor | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM competitors WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToCompetitor(res.rows[0]);
      }
    } catch (err) {
      console.warn("[CompetitorRepository.findById Error]: fallback to memory", err);
    }

    const item = db.competitors.get(id);
    if (!item || item.organizationId !== organizationId || item.audit.deletedAt) return null;
    return item;
  }

  public async findByOrganizationId(organizationId: string, params?: QueryParams): Promise<PaginatedResult<Competitor>> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM competitors WHERE organization_id = $1 AND deleted_at IS NULL;`;
      const res = await this.pg.query(sql, [organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        const mapped = res.rows.map(row => this.mapRowToCompetitor(row));
        return paginateArray(mapped, params);
      }
    } catch (err) {
      console.warn("[CompetitorRepository.findByOrganizationId Error]: fallback to memory", err);
    }

    const list = Array.from(db.competitors.values()).filter(
      c => c.organizationId === organizationId && (params?.includeDeleted || !c.audit.deletedAt)
    );
    return paginateArray(list, params);
  }

  public async findByDomain(organizationId: string, domain: string): Promise<Competitor | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM competitors WHERE LOWER(domain) = LOWER($1) AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
      const res = await this.pg.query(sql, [domain, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToCompetitor(res.rows[0]);
      }
    } catch (err) {
      console.warn("[CompetitorRepository.findByDomain Error]: fallback to memory", err);
    }

    for (const item of db.competitors.values()) {
      if (item.domain.toLowerCase() === domain.toLowerCase() && item.organizationId === organizationId && !item.audit.deletedAt) {
        return item;
      }
    }
    return null;
  }

  public async save(competitor: Competitor): Promise<Competitor> {
    enforceTenantContext(competitor.organizationId);
    try {
      const sql = `
        INSERT INTO competitors (
          id, organization_id, name, domain, status, brand_name, classification,
          discovery_source, discovery_evidence, confidence, first_discovered_at,
          last_observed_at, last_monitored_at, monitoring_status, notes_metadata,
          created_at, updated_at, created_by, updated_by, version
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
        ON CONFLICT (organization_id, domain) DO UPDATE SET
          name = EXCLUDED.name,
          status = EXCLUDED.status,
          brand_name = EXCLUDED.brand_name,
          classification = EXCLUDED.classification,
          discovery_source = EXCLUDED.discovery_source,
          discovery_evidence = EXCLUDED.discovery_evidence,
          confidence = EXCLUDED.confidence,
          last_observed_at = EXCLUDED.last_observed_at,
          last_monitored_at = EXCLUDED.last_monitored_at,
          monitoring_status = EXCLUDED.monitoring_status,
          notes_metadata = EXCLUDED.notes_metadata,
          updated_at = EXCLUDED.updated_at,
          updated_by = EXCLUDED.updated_by,
          version = competitors.version + 1;
      `;
      await this.pg.query(sql, [
        competitor.id,
        competitor.organizationId,
        competitor.name,
        competitor.domain,
        competitor.status,
        competitor.brandName || null,
        competitor.classification,
        competitor.discoverySource || null,
        competitor.discoveryEvidence ? JSON.stringify(competitor.discoveryEvidence) : null,
        competitor.confidence !== undefined ? competitor.confidence : null,
        competitor.firstDiscoveredAt || new Date().toISOString(),
        competitor.lastObservedAt || new Date().toISOString(),
        competitor.lastMonitoredAt || null,
        competitor.monitoringStatus,
        competitor.notesMetadata ? JSON.stringify(competitor.notesMetadata) : null,
        competitor.audit.createdAt,
        competitor.audit.updatedAt,
        competitor.audit.createdBy,
        competitor.audit.updatedBy,
        competitor.audit.version
      ]);
    } catch (err) {
      console.warn("[CompetitorRepository.save Error]: fallback to memory", err);
    }

    db.competitors.set(competitor.id, competitor);
    return competitor;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    try {
      const sql = `UPDATE competitors SET deleted_at = NOW(), updated_by = $1 WHERE id = $2 AND organization_id = $3;`;
      await this.pg.query(sql, [deletedBy, id, organizationId]);
    } catch (err) {
      console.warn("[CompetitorRepository.deleteSoft Error]: fallback to memory", err);
    }

    const item = db.competitors.get(id);
    if (!item || item.organizationId !== organizationId) return false;
    item.audit.deletedAt = new Date().toISOString();
    item.audit.updatedBy = deletedBy;
    item.audit.updatedAt = new Date().toISOString();
    return true;
  }

  public async saveChange(change: CompetitorChange): Promise<CompetitorChange> {
    enforceTenantContext(change.organizationId);
    try {
      const sql = `
        INSERT INTO competitor_changes (
          id, organization_id, competitor_id, changed_field, previous_value, new_value, change_type, observed_at, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);
      `;
      await this.pg.query(sql, [
        change.id,
        change.organizationId,
        change.competitorId,
        change.changedField,
        change.previousValue,
        change.newValue,
        change.changeType,
        change.observedAt,
        change.createdAt
      ]);
    } catch (err) {
      console.warn("[CompetitorRepository.saveChange Error]: fallback to memory", err);
    }

    db.competitorChanges.set(change.id, change);
    return change;
  }

  public async findChangesByCompetitorId(organizationId: string, competitorId: string): Promise<CompetitorChange[]> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM competitor_changes WHERE competitor_id = $1 AND organization_id = $2 ORDER BY observed_at DESC;`;
      const res = await this.pg.query(sql, [competitorId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return res.rows.map(row => this.mapRowToCompetitorChange(row));
      }
    } catch (err) {
      console.warn("[CompetitorRepository.findChangesByCompetitorId Error]: fallback to memory", err);
    }

    return Array.from(db.competitorChanges.values())
      .filter(c => c.competitorId === competitorId && c.organizationId === organizationId)
      .sort((a, b) => new Date(b.observedAt).getTime() - new Date(a.observedAt).getTime());
  }
}

export class CompetitiveSeoFindingRepository implements ICompetitiveSeoFindingRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  private mapRowToFinding(row: Record<string, unknown>): CompetitiveSeoFinding {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      competitorId: row.competitor_id as string,
      findingType: row.finding_type as CompetitiveSeoFinding["findingType"],
      comparisonScope: row.comparison_scope as string,
      competitivePosition: row.competitive_position as CompetitiveSeoFinding["competitivePosition"],
      tenantValue: (row.tenant_value as string) || undefined,
      competitorValue: (row.competitor_value as string) || undefined,
      difference: row.difference !== null && row.difference !== undefined ? Number(row.difference) : undefined,
      differenceDirection: row.difference_direction as CompetitiveSeoFinding["differenceDirection"],
      severity: row.severity as CompetitiveSeoFinding["severity"],
      evidence: typeof row.evidence === "string" ? JSON.parse(row.evidence) : ((row.evidence as CompetitiveSeoFinding["evidence"]) || {}),
      sourceReference: (row.source_reference as string) || undefined,
      calculationMetadata: typeof row.calculation_metadata === "string" ? JSON.parse(row.calculation_metadata) : ((row.calculation_metadata as Record<string, unknown>) || {}),
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
      version: row.version as number
    };
  }

  public async findById(organizationId: string, id: string): Promise<CompetitiveSeoFinding | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM competitive_seo_findings WHERE id = $1 AND organization_id = $2 LIMIT 1;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToFinding(res.rows[0]);
      }
    } catch (err) {
      console.warn("[CompetitiveSeoFindingRepository.findById Error]: fallback to memory", err);
    }

    const item = db.competitiveSeoFindings.get(id);
    if (!item || item.organizationId !== organizationId) return null;
    return item;
  }

  public async findByCompetitorId(organizationId: string, competitorId: string): Promise<CompetitiveSeoFinding[]> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM competitive_seo_findings WHERE competitor_id = $1 AND organization_id = $2 ORDER BY created_at DESC;`;
      const res = await this.pg.query(sql, [competitorId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return res.rows.map(row => this.mapRowToFinding(row));
      }
    } catch (err) {
      console.warn("[CompetitiveSeoFindingRepository.findByCompetitorId Error]: fallback to memory", err);
    }

    return Array.from(db.competitiveSeoFindings.values())
      .filter(f => f.competitorId === competitorId && f.organizationId === organizationId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public async findByOrganizationId(organizationId: string, params?: QueryParams): Promise<PaginatedResult<CompetitiveSeoFinding>> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM competitive_seo_findings WHERE organization_id = $1 ORDER BY created_at DESC;`;
      const res = await this.pg.query(sql, [organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        const mapped = res.rows.map(row => this.mapRowToFinding(row));
        return paginateArray(mapped, params);
      }
    } catch (err) {
      console.warn("[CompetitiveSeoFindingRepository.findByOrganizationId Error]: fallback to memory", err);
    }

    const list = Array.from(db.competitiveSeoFindings.values()).filter(
      f => f.organizationId === organizationId
    ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return paginateArray(list, params);
  }

  public async save(finding: CompetitiveSeoFinding): Promise<CompetitiveSeoFinding> {
    enforceTenantContext(finding.organizationId);
    try {
      const sql = `
        INSERT INTO competitive_seo_findings (
          id, organization_id, competitor_id, finding_type, comparison_scope, competitive_position,
          tenant_value, competitor_value, difference, difference_direction, severity,
          evidence, source_reference, calculation_metadata, created_at, updated_at, version
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        ON CONFLICT (id) DO UPDATE SET
          finding_type = EXCLUDED.finding_type,
          comparison_scope = EXCLUDED.comparison_scope,
          competitive_position = EXCLUDED.competitive_position,
          tenant_value = EXCLUDED.tenant_value,
          competitor_value = EXCLUDED.competitor_value,
          difference = EXCLUDED.difference,
          difference_direction = EXCLUDED.difference_direction,
          severity = EXCLUDED.severity,
          evidence = EXCLUDED.evidence,
          source_reference = EXCLUDED.source_reference,
          calculation_metadata = EXCLUDED.calculation_metadata,
          updated_at = EXCLUDED.updated_at,
          version = competitive_seo_findings.version + 1;
      `;
      await this.pg.query(sql, [
        finding.id,
        finding.organizationId,
        finding.competitorId,
        finding.findingType,
        finding.comparisonScope,
        finding.competitivePosition,
        finding.tenantValue || null,
        finding.competitorValue || null,
        finding.difference !== undefined ? finding.difference : null,
        finding.differenceDirection,
        finding.severity,
        JSON.stringify(finding.evidence),
        finding.sourceReference || null,
        JSON.stringify(finding.calculationMetadata),
        finding.createdAt,
        finding.updatedAt,
        finding.version
      ]);
    } catch (err) {
      console.warn("[CompetitiveSeoFindingRepository.save Error]: fallback to memory", err);
    }

    db.competitiveSeoFindings.set(finding.id, finding);
    return finding;
  }

  public async deleteSoft(organizationId: string, id: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    try {
      const sql = `DELETE FROM competitive_seo_findings WHERE id = $1 AND organization_id = $2;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        db.competitiveSeoFindings.delete(id);
        return true;
      }
    } catch (err) {
      console.warn("[CompetitiveSeoFindingRepository.deleteSoft Error]: fallback to memory", err);
    }

    if (db.competitiveSeoFindings.has(id)) {
      const item = db.competitiveSeoFindings.get(id);
      if (item && item.organizationId === organizationId) {
        db.competitiveSeoFindings.delete(id);
        return true;
      }
    }
    return false;
  }
}

export class HistoricalMetricRepository implements IHistoricalMetricRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async save(metric: HistoricalMetric): Promise<HistoricalMetric> {
    enforceTenantContext(metric.organizationId);
    const sql = `
      INSERT INTO historical_metrics (id, organization_id, target_type, target_id, metric_name, metric_value, dimensions, timestamp, created_at, created_by, version)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11);
    `;
    await this.pg.query(sql, [
      metric.id,
      metric.organizationId,
      metric.targetType,
      metric.targetId,
      metric.metricName,
      metric.metricValue,
      JSON.stringify(metric.dimensions),
      metric.timestamp,
      metric.audit.createdAt,
      metric.audit.createdBy,
      metric.audit.version
    ]);

    db.historicalMetrics.set(metric.id, metric);
    return metric;
  }

  public async findMetrics(
    organizationId: string,
    targetType: string,
    targetId: string,
    metricName?: string,
    startTime?: Date | string,
    endTime?: Date | string
  ): Promise<HistoricalMetric[]> {
    enforceTenantContext(organizationId);
    let sql = `SELECT * FROM historical_metrics WHERE organization_id = $1 AND target_type = $2 AND target_id = $3`;
    const params: unknown[] = [organizationId, targetType, targetId];

    if (metricName) {
      params.push(metricName);
      sql += ` AND metric_name = $${params.length}`;
    }
    if (startTime) {
      params.push(startTime);
      sql += ` AND timestamp >= $${params.length}`;
    }
    if (endTime) {
      params.push(endTime);
      sql += ` AND timestamp <= $${params.length}`;
    }

    sql += ` ORDER BY timestamp DESC;`;
    await this.pg.query(sql, params);

    return Array.from(db.historicalMetrics.values()).filter(m => {
      if (m.organizationId !== organizationId) return false;
      if (m.targetType !== targetType) return false;
      if (m.targetId !== targetId) return false;
      if (metricName && m.metricName !== metricName) return false;
      if (startTime && new Date(m.timestamp) < new Date(startTime)) return false;
      if (endTime && new Date(m.timestamp) > new Date(endTime)) return false;
      return true;
    }).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }
}

export class PostgresDiagnosticFindingRepository implements IDiagnosticFindingRepository {
  private pg: PostgresClient;
  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async findById(organizationId: string, id: string): Promise<DiagnosticFinding | null> {
    enforceTenantContext(organizationId);
    const sql = `SELECT * FROM diagnostic_findings WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;`;
    await this.pg.query(sql, [id, organizationId]);

    const item = db.diagnosticFindings.get(id);
    if (!item || item.organizationId !== organizationId || item.audit.deletedAt) return null;
    return item;
  }

  public async findByWebsiteId(organizationId: string, websiteId: string, params?: QueryParams): Promise<PaginatedResult<DiagnosticFinding>> {
    enforceTenantContext(organizationId);
    const sql = `SELECT * FROM diagnostic_findings WHERE website_id = $1 AND organization_id = $2 AND deleted_at IS NULL;`;
    await this.pg.query(sql, [websiteId, organizationId]);

    const list = Array.from(db.diagnosticFindings.values()).filter(
      df => df.websiteId === websiteId && df.organizationId === organizationId && (params?.includeDeleted || !df.audit.deletedAt)
    );
    return paginateArray(list, params);
  }

  public async findByCodeAndResource(organizationId: string, websiteId: string, code: string, affectedResource: string): Promise<DiagnosticFinding | null> {
    enforceTenantContext(organizationId);
    const sql = `SELECT * FROM diagnostic_findings WHERE website_id = $1 AND code = $2 AND affected_resource = $3 AND organization_id = $4 AND deleted_at IS NULL LIMIT 1;`;
    await this.pg.query(sql, [websiteId, code, affectedResource, organizationId]);

    for (const item of db.diagnosticFindings.values()) {
      if (item.websiteId === websiteId && item.code === code && item.affectedResource === affectedResource && item.organizationId === organizationId && !item.audit.deletedAt) {
        return item;
      }
    }
    return null;
  }

  public async save(finding: DiagnosticFinding): Promise<DiagnosticFinding> {
    enforceTenantContext(finding.organizationId);
    const sql = `
      INSERT INTO diagnostic_findings (id, organization_id, website_id, category, code, title, explanation, severity, confidence, status, affected_resource, evidence, created_at, updated_at, created_by, updated_by, version)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      ON CONFLICT (organization_id, website_id, code, affected_resource) DO UPDATE SET
        title = EXCLUDED.title,
        explanation = EXCLUDED.explanation,
        severity = EXCLUDED.severity,
        confidence = EXCLUDED.confidence,
        status = EXCLUDED.status,
        evidence = EXCLUDED.evidence,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by,
        version = diagnostic_findings.version + 1;
    `;
    await this.pg.query(sql, [
      finding.id,
      finding.organizationId,
      finding.websiteId,
      finding.category,
      finding.code,
      finding.title,
      finding.explanation,
      finding.severity,
      finding.confidence,
      finding.status,
      finding.affectedResource,
      JSON.stringify(finding.evidence),
      finding.audit.createdAt,
      finding.audit.updatedAt,
      finding.audit.createdBy,
      finding.audit.updatedBy,
      finding.audit.version
    ]);

    // Emulate PostgreSQL UNIQUE ON CONFLICT constraint for in-memory database simulation
    for (const [key, existing] of db.diagnosticFindings.entries()) {
      if (
        existing.organizationId === finding.organizationId &&
        existing.websiteId === finding.websiteId &&
        existing.code === finding.code &&
        existing.affectedResource === finding.affectedResource
      ) {
        db.diagnosticFindings.delete(key);
      }
    }

    db.diagnosticFindings.set(finding.id, finding);
    return finding;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const sql = `UPDATE diagnostic_findings SET deleted_at = NOW(), updated_by = $1 WHERE id = $2 AND organization_id = $3;`;
    await this.pg.query(sql, [deletedBy, id, organizationId]);

    const item = db.diagnosticFindings.get(id);
    if (!item || item.organizationId !== organizationId) return false;
    item.audit.deletedAt = new Date().toISOString();
    item.audit.updatedBy = deletedBy;
    item.audit.updatedAt = new Date().toISOString();
    return true;
  }

  public async linkFindings(organizationId: string, sourceId: string, targetId: string, type: FindingRelationshipType): Promise<void> {
    enforceTenantContext(organizationId);
    const sql = `
      INSERT INTO diagnostic_finding_relationships (organization_id, source_finding_id, target_finding_id, relationship_type, created_at, updated_at, created_by, updated_by, version)
      VALUES ($1, $2, $3, $4, NOW(), NOW(), 'system', 'system', 1)
      ON CONFLICT DO NOTHING;
    `;
    await this.pg.query(sql, [organizationId, sourceId, targetId, type]);

    const exists = db.diagnosticFindingRelationships.some(
      r => r.sourceFindingId === sourceId && r.targetFindingId === targetId && r.relationshipType === type
    );
    if (!exists) {
      db.diagnosticFindingRelationships.push({
        organizationId,
        sourceFindingId: sourceId,
        targetFindingId: targetId,
        relationshipType: type,
        audit: {
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          createdBy: "system",
          updatedBy: "system",
          version: 1
        }
      });
    }
  }

  public async getLinkedFindings(organizationId: string, findingId: string): Promise<DiagnosticFindingRelationship[]> {
    enforceTenantContext(organizationId);
    const sql = `
      SELECT * FROM diagnostic_finding_relationships
      WHERE (source_finding_id = $1 OR target_finding_id = $1) AND organization_id = $2 AND deleted_at IS NULL;
    `;
    await this.pg.query(sql, [findingId, organizationId]);

    return db.diagnosticFindingRelationships.filter(
      r => (r.sourceFindingId === findingId || r.targetFindingId === findingId) && r.organizationId === organizationId && !r.audit.deletedAt
    );
  }
}

export class EntityRepository implements IEntityRepository {
  private pg: PostgresClient;

  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async findById(organizationId: string, id: string): Promise<Entity | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM entities WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;",
      [id, organizationId]
    );
    return result.rowCount && result.rowCount > 0 ? mapEntityRow(result.rows[0]) : null;
  }

  public async findByName(organizationId: string, name: string): Promise<Entity | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM entities WHERE LOWER(name) = LOWER($1) AND organization_id = $2 AND deleted_at IS NULL ORDER BY created_at DESC, id ASC LIMIT 1;",
      [name.trim(), organizationId]
    );
    return result.rowCount && result.rowCount > 0 ? mapEntityRow(result.rows[0]) : null;
  }

  public async findByOrganizationId(organizationId: string, params?: QueryParams): Promise<PaginatedResult<Entity>> {
    enforceTenantContext(organizationId);
    const includeDeleted = params?.includeDeleted === true;
    const predicate = includeDeleted ? "organization_id = $1" : "organization_id = $1 AND deleted_at IS NULL";
    const count = await this.pg.query("SELECT COUNT(*)::int AS total_count FROM entities WHERE " + predicate + ";", [organizationId]);
    const limit = Math.max(1, Math.min(params?.limit ?? 100, 500));
    const offset = Math.max(0, params?.offset ?? 0);
    const rows = await this.pg.query(
      "SELECT * FROM entities WHERE " + predicate + " ORDER BY created_at DESC, id ASC LIMIT $2 OFFSET $3;",
      [organizationId, limit, offset]
    );
    return { data: rows.rows.map(mapEntityRow), totalCount: Number(count.rows[0]?.total_count ?? 0), limit, offset };
  }

  public async findByBrandId(organizationId: string, brandId: string, params?: QueryParams): Promise<PaginatedResult<Entity>> {
    enforceTenantContext(organizationId);
    const includeDeleted = params?.includeDeleted === true;
    const entityPredicate = includeDeleted ? "" : " AND e.deleted_at IS NULL";
    const associationPredicate = " AND bea.deleted_at IS NULL";
    const countSql =
      "SELECT COUNT(DISTINCT e.id)::int AS total_count FROM entities e " +
      "INNER JOIN brand_entity_associations bea ON bea.entity_id = e.id AND bea.organization_id = e.organization_id " +
      "WHERE bea.brand_id = $1 AND bea.organization_id = $2" + associationPredicate + entityPredicate + ";";
    const count = await this.pg.query(countSql, [brandId, organizationId]);
    const limit = Math.max(1, Math.min(params?.limit ?? 100, 500));
    const offset = Math.max(0, params?.offset ?? 0);
    const rows = await this.pg.query(
      "SELECT DISTINCT e.* FROM entities e " +
      "INNER JOIN brand_entity_associations bea ON bea.entity_id = e.id AND bea.organization_id = e.organization_id " +
      "WHERE bea.brand_id = $1 AND bea.organization_id = $2" + associationPredicate + entityPredicate +
      " ORDER BY e.created_at DESC, e.id ASC LIMIT $3 OFFSET $4;",
      [brandId, organizationId, limit, offset]
    );
    return { data: rows.rows.map(mapEntityRow), totalCount: Number(count.rows[0]?.total_count ?? 0), limit, offset };
  }

  public async save(entity: Entity): Promise<Entity> {
    enforceTenantContext(entity.organizationId);
    const properties: Record<string, unknown> = { ...(entity.properties || {}) };
    const projected: Record<string, unknown> = {
      wikidataId: entity.wikidataId,
      wikipediaUrl: entity.wikipediaUrl,
      aliases: entity.aliases,
      provenance: entity.provenance,
      authorityScore: entity.authorityScore,
      completenessScore: entity.completenessScore,
      status: entity.status,
      confidence: entity.confidence
    };
    for (const [key, value] of Object.entries(projected)) {
      if (value === undefined) delete properties[key];
      else properties[key] = value;
    }

    const result = await this.pg.query(
      `INSERT INTO entities (
        id, organization_id, name, entity_type, description, properties,
        created_at, updated_at, created_by, updated_by, version
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        entity_type = EXCLUDED.entity_type,
        description = EXCLUDED.description,
        properties = EXCLUDED.properties,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by,
        version = EXCLUDED.version
      WHERE entities.organization_id = EXCLUDED.organization_id
      RETURNING *;`,
      [
        entity.id, entity.organizationId, entity.name, entity.type, entity.description ?? null,
        JSON.stringify(properties), entity.audit.createdAt, entity.audit.updatedAt,
        entity.audit.createdBy, entity.audit.updatedBy, entity.audit.version
      ]
    );
    if (!result.rowCount || result.rowCount === 0) {
      throw new Error("Entity persistence rejected: ID is already owned by another Organization.");
    }
    return mapEntityRow(result.rows[0]);
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "UPDATE entities SET deleted_at = NOW(), updated_by = $1, updated_at = NOW(), version = version + 1 WHERE id = $2 AND organization_id = $3 AND deleted_at IS NULL RETURNING id;",
      [deletedBy, id, organizationId]
    );
    return Boolean(result.rowCount && result.rowCount > 0);
  }

  public async getRelationships(organizationId: string): Promise<EntityRelationship[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM entity_relationships WHERE organization_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC, id ASC;",
      [organizationId]
    );
    return result.rows.map(mapEntityRelationshipRow);
  }

  public async saveRelationship(relationship: EntityRelationship): Promise<EntityRelationship> {
    enforceTenantContext(relationship.organizationId);
    const properties: Record<string, unknown> = { ...(relationship.properties || {}) };
    properties.confidence = relationship.confidence;
    properties.direction = relationship.direction || "directed";
    if (relationship.provenance !== undefined) properties.provenance = relationship.provenance;
    if (relationship.metadata !== undefined) properties.metadata = relationship.metadata;

    const result = await this.pg.query(
      `INSERT INTO entity_relationships (
        id, organization_id, source_entity_id, target_entity_id, relationship_type, weight, properties,
        created_at, updated_at, created_by, updated_by, version
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (organization_id, source_entity_id, target_entity_id, relationship_type) WHERE deleted_at IS NULL
      DO UPDATE SET
        weight = EXCLUDED.weight,
        properties = EXCLUDED.properties,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by,
        version = entity_relationships.version + 1
      RETURNING *;`,
      [
        relationship.id, relationship.organizationId, relationship.sourceEntityId, relationship.targetEntityId,
        relationship.relationshipType, relationship.weight, JSON.stringify(properties),
        relationship.audit.createdAt, relationship.audit.updatedAt,
        relationship.audit.createdBy, relationship.audit.updatedBy, relationship.audit.version
      ]
    );
    if (!result.rowCount || result.rowCount === 0) throw new Error("Entity relationship persistence returned no row.");
    return mapEntityRelationshipRow(result.rows[0]);
  }

  public async deleteRelationship(organizationId: string, sourceId: string, targetId: string, type: RelationshipType): Promise<boolean> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "UPDATE entity_relationships SET deleted_at = NOW(), updated_at = NOW(), version = version + 1 WHERE organization_id = $1 AND source_entity_id = $2 AND target_entity_id = $3 AND relationship_type = $4 AND deleted_at IS NULL RETURNING id;",
      [organizationId, sourceId, targetId, type]
    );
    return Boolean(result.rowCount && result.rowCount > 0);
  }
}

/** Explicit process-local adapter for tests and deterministic demo fixtures only. */
export class InMemoryEntityRepository implements IEntityRepository {
  public async findById(organizationId: string, id: string): Promise<Entity | null> {
    enforceTenantContext(organizationId);
    const entity = db.entities.get(id);
    return !entity || entity.organizationId !== organizationId || entity.audit.deletedAt ? null : entity;
  }

  public async findByName(organizationId: string, name: string): Promise<Entity | null> {
    enforceTenantContext(organizationId);
    for (const entity of db.entities.values()) {
      if (entity.organizationId === organizationId && !entity.audit.deletedAt && entity.name.trim().toLowerCase() === name.trim().toLowerCase()) return entity;
    }
    return null;
  }

  public async findByOrganizationId(organizationId: string, params?: QueryParams): Promise<PaginatedResult<Entity>> {
    enforceTenantContext(organizationId);
    return paginateArray(Array.from(db.entities.values()).filter(entity =>
      entity.organizationId === organizationId && (params?.includeDeleted || !entity.audit.deletedAt)
    ), params);
  }

  public async findByBrandId(organizationId: string, brandId: string, params?: QueryParams): Promise<PaginatedResult<Entity>> {
    enforceTenantContext(organizationId);
    const linkedIds = new Set(db.brandEntityAssociations.filter(link =>
      link.organizationId === organizationId && link.brandId === brandId && !link.audit.deletedAt
    ).map(link => link.entityId));
    return paginateArray(Array.from(db.entities.values()).filter(entity =>
      linkedIds.has(entity.id) && entity.organizationId === organizationId && (params?.includeDeleted || !entity.audit.deletedAt)
    ), params);
  }

  public async save(entity: Entity): Promise<Entity> {
    enforceTenantContext(entity.organizationId);
    const existing = db.entities.get(entity.id);
    if (existing && existing.organizationId !== entity.organizationId) throw new Error("Tenant Isolation Exception: Cannot change Entity ownership.");
    db.entities.set(entity.id, entity);
    return entity;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const entity = db.entities.get(id);
    if (!entity || entity.organizationId !== organizationId || entity.audit.deletedAt) return false;
    entity.audit.deletedAt = new Date().toISOString();
    entity.audit.updatedAt = new Date().toISOString();
    entity.audit.updatedBy = deletedBy;
    return true;
  }

  public async getRelationships(organizationId: string): Promise<EntityRelationship[]> {
    enforceTenantContext(organizationId);
    return db.relationships.filter(rel => rel.organizationId === organizationId && !rel.audit.deletedAt);
  }

  public async saveRelationship(relationship: EntityRelationship): Promise<EntityRelationship> {
    enforceTenantContext(relationship.organizationId);
    const source = db.entities.get(relationship.sourceEntityId);
    const target = db.entities.get(relationship.targetEntityId);
    if (!source || source.organizationId !== relationship.organizationId ||
        !target || target.organizationId !== relationship.organizationId) {
      throw new Error("Entity relationship requires both endpoints to belong to the same Organization.");
    }
    const idOwner = db.relationships.find(rel => rel.id === relationship.id && rel.organizationId !== relationship.organizationId);
    if (idOwner) throw new Error("Tenant Isolation Exception: Cannot change EntityRelationship ownership.");
    const existing = db.relationships.find(rel =>
      rel.organizationId === relationship.organizationId &&
      rel.sourceEntityId === relationship.sourceEntityId &&
      rel.targetEntityId === relationship.targetEntityId &&
      rel.relationshipType === relationship.relationshipType &&
      !rel.audit.deletedAt
    );
    if (existing) {
      Object.assign(existing, relationship, { id: existing.id, audit: { ...relationship.audit, createdAt: existing.audit.createdAt } });
      return existing;
    }
    db.relationships.push(relationship);
    return relationship;
  }

  public async deleteRelationship(organizationId: string, sourceId: string, targetId: string, type: RelationshipType): Promise<boolean> {
    enforceTenantContext(organizationId);
    const item = db.relationships.find(rel => rel.organizationId === organizationId && rel.sourceEntityId === sourceId && rel.targetEntityId === targetId && rel.relationshipType === type && !rel.audit.deletedAt);
    if (!item) return false;
    item.audit.deletedAt = new Date().toISOString();
    return true;
  }
}

export class BrandEntityAssociationRepository implements IBrandEntityAssociationRepository {
  private pg: PostgresClient;

  constructor(pg?: PostgresClient) {
    this.pg = pg || PostgresClient.getInstance();
  }

  public async findById(organizationId: string, id: string): Promise<BrandEntityAssociation | null> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM brand_entity_associations WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1;",
      [id, organizationId]
    );
    return result.rowCount && result.rowCount > 0 ? mapBrandEntityAssociationRow(result.rows[0]) : null;
  }

  public async findByBrandId(organizationId: string, brandId: string): Promise<BrandEntityAssociation[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM brand_entity_associations WHERE organization_id = $1 AND brand_id = $2 AND deleted_at IS NULL ORDER BY created_at DESC, id ASC;",
      [organizationId, brandId]
    );
    return result.rows.map(mapBrandEntityAssociationRow);
  }

  public async findByEntityId(organizationId: string, entityId: string): Promise<BrandEntityAssociation[]> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "SELECT * FROM brand_entity_associations WHERE organization_id = $1 AND entity_id = $2 AND deleted_at IS NULL ORDER BY created_at DESC, id ASC;",
      [organizationId, entityId]
    );
    return result.rows.map(mapBrandEntityAssociationRow);
  }

  public async save(association: BrandEntityAssociation): Promise<BrandEntityAssociation> {
    enforceTenantContext(association.organizationId);
    const result = await this.pg.query(
      `INSERT INTO brand_entity_associations (
        id, organization_id, brand_id, entity_id, relationship_type, weight, properties,
        created_at, updated_at, created_by, updated_by, version
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (organization_id, brand_id, entity_id, relationship_type) WHERE deleted_at IS NULL
      DO UPDATE SET
        weight = EXCLUDED.weight,
        properties = EXCLUDED.properties,
        updated_at = EXCLUDED.updated_at,
        updated_by = EXCLUDED.updated_by,
        version = brand_entity_associations.version + 1
      RETURNING *;`,
      [
        association.id, association.organizationId, association.brandId, association.entityId,
        association.relationshipType, association.weight, JSON.stringify(association.properties || {}),
        association.audit.createdAt, association.audit.updatedAt,
        association.audit.createdBy, association.audit.updatedBy, association.audit.version
      ]
    );
    if (!result.rowCount || result.rowCount === 0) throw new Error("Brand–Entity association persistence returned no row.");
    return mapBrandEntityAssociationRow(result.rows[0]);
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const result = await this.pg.query(
      "UPDATE brand_entity_associations SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1, version = version + 1 WHERE id = $2 AND organization_id = $3 AND deleted_at IS NULL RETURNING id;",
      [deletedBy, id, organizationId]
    );
    return Boolean(result.rowCount && result.rowCount > 0);
  }
}

export class InMemoryBrandEntityAssociationRepository implements IBrandEntityAssociationRepository {
  public async findById(organizationId: string, id: string): Promise<BrandEntityAssociation | null> {
    enforceTenantContext(organizationId);
    return db.brandEntityAssociations.find(item => item.id === id && item.organizationId === organizationId && !item.audit.deletedAt) || null;
  }

  public async findByBrandId(organizationId: string, brandId: string): Promise<BrandEntityAssociation[]> {
    enforceTenantContext(organizationId);
    return db.brandEntityAssociations.filter(item => item.organizationId === organizationId && item.brandId === brandId && !item.audit.deletedAt);
  }

  public async findByEntityId(organizationId: string, entityId: string): Promise<BrandEntityAssociation[]> {
    enforceTenantContext(organizationId);
    return db.brandEntityAssociations.filter(item => item.organizationId === organizationId && item.entityId === entityId && !item.audit.deletedAt);
  }

  public async save(association: BrandEntityAssociation): Promise<BrandEntityAssociation> {
    enforceTenantContext(association.organizationId);
    const idOwner = db.brandEntityAssociations.find(item => item.id === association.id && item.organizationId !== association.organizationId);
    if (idOwner) throw new Error("Tenant Isolation Exception: Cannot change BrandEntityAssociation ownership.");
    const brand = db.brands.get(association.brandId);
    const entity = db.entities.get(association.entityId);
    if (!brand || brand.organizationId !== association.organizationId || !entity || entity.organizationId !== association.organizationId) {
      throw new Error("Brand–Entity association requires both records to belong to the same Organization.");
    }
    const existing = db.brandEntityAssociations.find(item =>
      item.organizationId === association.organizationId &&
      item.brandId === association.brandId &&
      item.entityId === association.entityId &&
      item.relationshipType === association.relationshipType &&
      !item.audit.deletedAt
    );
    if (existing) {
      Object.assign(existing, association, { id: existing.id, audit: { ...association.audit, createdAt: existing.audit.createdAt } });
      return existing;
    }
    db.brandEntityAssociations.push(association);
    return association;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const item = db.brandEntityAssociations.find(item => item.id === id && item.organizationId === organizationId && !item.audit.deletedAt);
    if (!item) return false;
    item.audit.deletedAt = new Date().toISOString();
    item.audit.updatedAt = new Date().toISOString();
    item.audit.updatedBy = deletedBy;
    return true;
  }
}

export class AIEngineRepository implements IAIEngineRepository {
  public async findById(id: string): Promise<AIEngine | null> {
    const engine = db.engines.get(id);
    if (!engine || engine.audit.deletedAt) return null;
    return engine;
  }

  public async findAll(params?: QueryParams): Promise<PaginatedResult<AIEngine>> {
    const list = Array.from(db.engines.values()).filter(
      e => (params?.includeDeleted || !e.audit.deletedAt)
    );
    return paginateArray(list, params);
  }

  public async save(engine: AIEngine): Promise<AIEngine> {
    db.engines.set(engine.id, engine);
    return engine;
  }

  public async deleteSoft(id: string, deletedBy: string): Promise<boolean> {
    const engine = db.engines.get(id);
    if (!engine) return false;
    engine.audit.deletedAt = new Date().toISOString();
    engine.audit.updatedBy = deletedBy;
    engine.audit.updatedAt = new Date().toISOString();
    return true;
  }
}

export class PromptRepository implements IPromptRepository {
  public async findById(organizationId: string, id: string): Promise<Prompt | null> {
    enforceTenantContext(organizationId);
    const prompt = db.prompts.get(id);
    if (!prompt || prompt.organizationId !== organizationId || prompt.audit.deletedAt) {
      return null;
    }
    return prompt;
  }

  public async findByBrandId(organizationId: string, brandId: string, params?: QueryParams): Promise<PaginatedResult<Prompt>> {
    enforceTenantContext(organizationId);
    const list = Array.from(db.prompts.values()).filter(
      p => p.organizationId === organizationId && p.brandId === brandId && (params?.includeDeleted || !p.audit.deletedAt)
    );
    return paginateArray(list, params);
  }

  public async save(prompt: Prompt): Promise<Prompt> {
    enforceTenantContext(prompt.organizationId);
    const existing = db.prompts.get(prompt.id);
    if (existing && existing.organizationId !== prompt.organizationId) {
      throw new Error("Tenant Isolation Exception: Cannot modify or change tenant ownership for existing Prompt.");
    }
    db.prompts.set(prompt.id, prompt);
    return prompt;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const prompt = db.prompts.get(id);
    if (!prompt || prompt.organizationId !== organizationId) return false;
    prompt.audit.deletedAt = new Date().toISOString();
    prompt.audit.updatedBy = deletedBy;
    prompt.audit.updatedAt = new Date().toISOString();
    return true;
  }
}

export class ObservationRepository implements IObservationRepository {
  public async findById(organizationId: string, id: string): Promise<AIObservation | null> {
    enforceTenantContext(organizationId);
    const obs = db.observations.get(id);
    if (!obs || obs.organizationId !== organizationId || obs.audit.deletedAt) {
      return null;
    }
    return obs;
  }

  public async findByPromptId(organizationId: string, promptId: string, params?: QueryParams): Promise<PaginatedResult<AIObservation>> {
    enforceTenantContext(organizationId);
    const list = Array.from(db.observations.values()).filter(
      o => o.organizationId === organizationId && o.promptId === promptId && (params?.includeDeleted || !o.audit.deletedAt)
    );
    return paginateArray(list, params);
  }

  public async findByEngineId(organizationId: string, engineId: string, params?: QueryParams): Promise<PaginatedResult<AIObservation>> {
    enforceTenantContext(organizationId);
    const list = Array.from(db.observations.values()).filter(
      o => o.organizationId === organizationId && o.engineId === engineId && (params?.includeDeleted || !o.audit.deletedAt)
    );
    return paginateArray(list, params);
  }

  public async save(observation: AIObservation): Promise<AIObservation> {
    enforceTenantContext(observation.organizationId);
    const existing = db.observations.get(observation.id);
    if (existing && existing.organizationId !== observation.organizationId) {
      throw new Error("Tenant Isolation Exception: Cannot modify or change tenant ownership for existing Observation.");
    }
    db.observations.set(observation.id, observation);
    return observation;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const obs = db.observations.get(id);
    if (!obs || obs.organizationId !== organizationId) return false;
    obs.audit.deletedAt = new Date().toISOString();
    obs.audit.updatedBy = deletedBy;
    obs.audit.updatedAt = new Date().toISOString();
    return true;
  }

  // Mentions
  public async findMentionsByObservationId(organizationId: string, observationId: string): Promise<BrandMention[]> {
    enforceTenantContext(organizationId);
    return Array.from(db.mentions.values()).filter(
      m => m.organizationId === organizationId && m.observationId === observationId && !m.audit.deletedAt
    );
  }

  public async saveMention(mention: BrandMention): Promise<BrandMention> {
    enforceTenantContext(mention.organizationId);
    const existing = db.mentions.get(mention.id);
    if (existing && existing.organizationId !== mention.organizationId) {
      throw new Error("Tenant Isolation Exception: Cannot modify or change tenant ownership for existing Mention.");
    }
    db.mentions.set(mention.id, mention);
    return mention;
  }

  // Citations
  public async findCitationsByObservationId(organizationId: string, observationId: string): Promise<Citation[]> {
    enforceTenantContext(organizationId);
    return Array.from(db.citations.values()).filter(
      c => c.organizationId === organizationId && c.observationId === observationId && !c.audit.deletedAt
    );
  }

  public async saveCitation(citation: Citation): Promise<Citation> {
    enforceTenantContext(citation.organizationId);
    const existing = db.citations.get(citation.id);
    if (existing && existing.organizationId !== citation.organizationId) {
      throw new Error("Tenant Isolation Exception: Cannot modify or change tenant ownership for existing Citation.");
    }
    db.citations.set(citation.id, citation);
    return citation;
  }
}

export class VisibilityScoreRepository implements IVisibilityScoreRepository {
  public async findByBrandId(organizationId: string, brandId: string, params?: QueryParams): Promise<PaginatedResult<VisibilityScore>> {
    enforceTenantContext(organizationId);
    const list = Array.from(db.visibilityScores.values()).filter(
      v => v.organizationId === organizationId && v.brandId === brandId && (params?.includeDeleted || !v.audit.deletedAt)
    );
    return paginateArray(list, params);
  }

  public async save(score: VisibilityScore): Promise<VisibilityScore> {
    enforceTenantContext(score.organizationId);
    const existing = db.visibilityScores.get(score.id);
    if (existing && existing.organizationId !== score.organizationId) {
      throw new Error("Tenant Isolation Exception: Cannot modify or change tenant ownership for existing VisibilityScore.");
    }
    db.visibilityScores.set(score.id, score);
    return score;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const score = db.visibilityScores.get(id);
    if (!score || score.organizationId !== organizationId) return false;
    score.audit.deletedAt = new Date().toISOString();
    score.audit.updatedBy = deletedBy;
    score.audit.updatedAt = new Date().toISOString();
    return true;
  }
}

export class RecommendationRepository implements IRecommendationRepository {
  public async findByBrandId(organizationId: string, brandId: string, params?: QueryParams): Promise<PaginatedResult<Recommendation>> {
    enforceTenantContext(organizationId);
    const list = Array.from(db.recommendations.values()).filter(
      r => r.organizationId === organizationId && r.brandId === brandId && (params?.includeDeleted || !r.audit.deletedAt)
    );
    return paginateArray(list, params);
  }

  public async save(rec: Recommendation): Promise<Recommendation> {
    enforceTenantContext(rec.organizationId);
    const existing = db.recommendations.get(rec.id);
    if (existing && existing.organizationId !== rec.organizationId) {
      throw new Error("Tenant Isolation Exception: Cannot modify or change tenant ownership for existing Recommendation.");
    }
    db.recommendations.set(rec.id, rec);
    return rec;
  }

  public async deleteSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    const rec = db.recommendations.get(id);
    if (!rec || rec.organizationId !== organizationId) return false;
    rec.audit.deletedAt = new Date().toISOString();
    rec.audit.updatedBy = deletedBy;
    rec.audit.updatedAt = new Date().toISOString();
    return true;
  }
}
