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
  public promptExecutions: Map<string, PromptExecution> = new Map();
  public positionObservations: Map<string, PositionObservation> = new Map();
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
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      pageId: row.page_id as string,
      overallScore: row.overall_score as number,
      answerability: typeof row.answerability === "string" ? JSON.parse(row.answerability) : ((row.answerability as AeoAnalysis["answerability"]) || {}),
      entityCoverage: typeof row.entity_coverage === "string" ? JSON.parse(row.entity_coverage) : ((row.entity_coverage as AeoAnalysis["entityCoverage"]) || []),
      semanticCoverage: typeof row.semantic_coverage === "string" ? JSON.parse(row.semantic_coverage) : ((row.semantic_coverage as AeoAnalysis["semanticCoverage"]) || {}),
      questionCoverage: typeof row.question_coverage === "string" ? JSON.parse(row.question_coverage) : ((row.question_coverage as AeoAnalysis["questionCoverage"]) || {}),
      citationReadiness: typeof row.citation_readiness === "string" ? JSON.parse(row.citation_readiness) : ((row.citation_readiness as AeoAnalysis["citationReadiness"]) || {}),
      structuredAnswerQuality: typeof row.structured_answer_quality === "string" ? JSON.parse(row.structured_answer_quality) : ((row.structured_answer_quality as AeoAnalysis["structuredAnswerQuality"]) || {}),
      kgAlignment: typeof row.kg_alignment === "string" ? JSON.parse(row.kg_alignment) : ((row.kg_alignment as AeoAnalysis["kgAlignment"]) || {}),
      scoringVersion: row.scoring_version as string,
      analyzerVersion: row.analyzer_version as string,
      provenance: typeof row.provenance === "string" ? JSON.parse(row.provenance) : ((row.provenance as AeoAnalysis["provenance"]) || {}),
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string
    };
  }

  private mapRowToFaqOpportunity(row: Record<string, unknown>): FaqOpportunity {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      pageId: row.page_id as string,
      question: row.question as string,
      sourceType: row.source_type as FaqOpportunity["sourceType"],
      evidenceSourceId: (row.evidence_source_id as string) || undefined,
      priority: row.priority as FaqOpportunity["priority"],
      impactScore: row.impact_score as number,
      status: row.status as FaqOpportunity["status"],
      createdAt: row.created_at as string
    };
  }

  private mapRowToKgAlignment(row: Record<string, unknown>): KgAlignment {
    return {
      id: row.id as string,
      organizationId: row.organization_id as string,
      pageId: row.page_id as string,
      alignmentType: row.alignment_type as KgAlignment["alignmentType"],
      entityName: row.entity_name as string,
      propertyName: (row.property_name as string) || undefined,
      expectedValue: (row.expected_value as string) || undefined,
      actualValue: (row.actual_value as string) || undefined,
      status: row.status as KgAlignment["status"],
      createdAt: row.created_at as string
    };
  }

  // AEO Analyses
  public async findAnalysisById(organizationId: string, id: string): Promise<AeoAnalysis | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM aeo_analyses WHERE id = $1 AND organization_id = $2 LIMIT 1;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToAnalysis(res.rows[0]);
      }
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findAnalysisById Error]: skipping DB.", err);
    }
    const item = db.aeoAnalyses.get(id);
    if (!item || item.organizationId !== organizationId) return null;
    return item;
  }

  public async findAnalysisByPageId(organizationId: string, pageId: string): Promise<AeoAnalysis | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM aeo_analyses WHERE page_id = $1 AND organization_id = $2 ORDER BY created_at DESC LIMIT 1;`;
      const res = await this.pg.query(sql, [pageId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToAnalysis(res.rows[0]);
      }
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findAnalysisByPageId Error]: skipping DB.", err);
    }
    for (const item of db.aeoAnalyses.values()) {
      if (item.pageId === pageId && item.organizationId === organizationId) {
        return item;
      }
    }
    return null;
  }

  public async findAnalysesByPageId(organizationId: string, pageId: string, params?: QueryParams): Promise<PaginatedResult<AeoAnalysis>> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM aeo_analyses WHERE page_id = $1 AND organization_id = $2 ORDER BY created_at DESC;`;
      const res = await this.pg.query(sql, [pageId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        const mapped = res.rows.map(row => this.mapRowToAnalysis(row));
        return paginateArray(mapped, params);
      }
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findAnalysesByPageId Error]: skipping DB.", err);
    }
    const list = Array.from(db.aeoAnalyses.values()).filter(
      v => v.pageId === pageId && v.organizationId === organizationId
    ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return paginateArray(list, params);
  }

  public async saveAnalysis(analysis: AeoAnalysis): Promise<AeoAnalysis> {
    enforceTenantContext(analysis.organizationId);
    try {
      const sql = `
        INSERT INTO aeo_analyses (id, organization_id, page_id, overall_score, answerability, entity_coverage, semantic_coverage, question_coverage, citation_readiness, structured_answer_quality, kg_alignment, scoring_version, analyzer_version, provenance, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        ON CONFLICT (page_id, analyzer_version, scoring_version) DO UPDATE SET
          overall_score = EXCLUDED.overall_score,
          answerability = EXCLUDED.answerability,
          entity_coverage = EXCLUDED.entity_coverage,
          semantic_coverage = EXCLUDED.semantic_coverage,
          question_coverage = EXCLUDED.question_coverage,
          citation_readiness = EXCLUDED.citation_readiness,
          structured_answer_quality = EXCLUDED.structured_answer_quality,
          kg_alignment = EXCLUDED.kg_alignment,
          provenance = EXCLUDED.provenance,
          updated_at = EXCLUDED.updated_at;
      `;
      await this.pg.query(sql, [
        analysis.id,
        analysis.organizationId,
        analysis.pageId,
        analysis.overallScore,
        JSON.stringify(analysis.answerability),
        JSON.stringify(analysis.entityCoverage),
        JSON.stringify(analysis.semanticCoverage),
        JSON.stringify(analysis.questionCoverage),
        JSON.stringify(analysis.citationReadiness),
        JSON.stringify(analysis.structuredAnswerQuality),
        JSON.stringify(analysis.kgAlignment),
        analysis.scoringVersion,
        analysis.analyzerVersion,
        JSON.stringify(analysis.provenance),
        analysis.createdAt,
        analysis.updatedAt
      ]);
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.saveAnalysis Error]: skipping DB.", err);
    }
    db.aeoAnalyses.set(analysis.id, analysis);
    return analysis;
  }

  public async deleteAnalysisSoft(organizationId: string, id: string, deletedBy: string): Promise<boolean> {
    enforceTenantContext(organizationId);
    try {
      const sql = `DELETE FROM aeo_analyses WHERE id = $1 AND organization_id = $2;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        db.aeoAnalyses.delete(id);
        return true;
      }
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.deleteAnalysisSoft Error]: skipping DB.", err);
    }
    if (db.aeoAnalyses.has(id)) {
      const item = db.aeoAnalyses.get(id);
      if (item && item.organizationId === organizationId) {
        db.aeoAnalyses.delete(id);
        return true;
      }
    }
    return false;
  }

  // FAQ Opportunities
  public async findFaqOpportunityById(organizationId: string, id: string): Promise<FaqOpportunity | null> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM faq_opportunities WHERE id = $1 AND organization_id = $2 LIMIT 1;`;
      const res = await this.pg.query(sql, [id, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return this.mapRowToFaqOpportunity(res.rows[0]);
      }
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
      const sql = `SELECT * FROM faq_opportunities WHERE page_id = $1 AND organization_id = $2 ORDER BY created_at DESC;`;
      const res = await this.pg.query(sql, [pageId, organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return res.rows.map(row => this.mapRowToFaqOpportunity(row));
      }
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findFaqOpportunitiesByPageId Error]: skipping DB.", err);
    }
    return Array.from(db.faqOpportunities.values()).filter(
      p => p.pageId === pageId && p.organizationId === organizationId
    );
  }

  public async findAllFaqOpportunities(organizationId: string): Promise<FaqOpportunity[]> {
    enforceTenantContext(organizationId);
    try {
      const sql = `SELECT * FROM faq_opportunities WHERE organization_id = $1 ORDER BY created_at DESC;`;
      const res = await this.pg.query(sql, [organizationId]);
      if (res.rowCount && res.rowCount > 0) {
        return res.rows.map(row => this.mapRowToFaqOpportunity(row));
      }
    } catch (err) {
      console.warn("[AeoContentIntelligenceRepository.findAllFaqOpportunities Error]: skipping DB.", err);
    }
    return Array.from(db.faqOpportunities.values()).filter(
      p => p.organizationId === organizationId
    );
  }

  public async saveFaqOpportunity(opportunity: FaqOpportunity): Promise<FaqOpportunity> {
    enforceTenantContext(opportunity.organizationId);
    try {
      const sql = `
        INSERT INTO faq_opportunities (id, organization_id, page_id, question, source_type, evidence_source_id, priority, impact_score, status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6
... (output truncated, full output saved to: /mnt/files/.composio/output/bash_down_stdout.txt)
Run 'cat /mnt/files/.composio/output/bash_down_stdout.txt' to view the full output, or use 'head -n 100 /mnt/files/.composio/output/bash_down_stdout.txt' / 'tail -n 100 /mnt/files/.composio/output/bash_down_stdout.txt' to view parts of it.