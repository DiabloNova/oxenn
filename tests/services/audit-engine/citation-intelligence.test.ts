import { CitationIntelligenceService } from "../../../src/features/ai-intelligence/services/citation-intelligence-service";
import { BrandRepository, CompetitorRepository, CitationIntelligenceRepository, PromptIntelligenceRepository, AIVisibilityAuditRepository } from "../../../src/features/ai-intelligence/repositories";
import { Brand, Competitor } from "../../../src/features/ai-intelligence/domain/types";
import { TenantContextManager } from "../../../src/core/database/tenant-context";
import * as assert from "assert";

export async function runCitationIntelligenceTests() {
  console.log("=========================================================================");
  console.log("AI CITATION INTELLIGENCE — SYSTEM, DOMAIN & SECURITY TEST SUITE");
  console.log("=========================================================================");

  const tenantA = "tenant-alpha-uuid";
  const tenantB = "tenant-beta-uuid";

  const brandRepo = new BrandRepository();
  const compRepo = new CompetitorRepository();
  const sources = new Map<string, import("../../../src/features/ai-intelligence/domain/types").CitationSource>();
  const occurrences = new Map<string, import("../../../src/features/ai-intelligence/domain/types").CitationOccurrence>();
  const repo = {
    findSourceByUrl: async (_t: string, url: string) => Array.from(sources.values()).find(x => x.canonicalUrl === url) || null,
    saveSource: async (source: import("../../../src/features/ai-intelligence/domain/types").CitationSource) => { const prior = Array.from(sources.values()).find(x => x.canonicalUrl === source.canonicalUrl); const saved = prior ? { ...source, id: prior.id, createdAt: prior.createdAt, occurrenceCount: prior.occurrenceCount } : source; sources.set(saved.id, saved); return saved; },
    findOccurrencesByExecutionId: async (t: string, id: string) => Array.from(occurrences.values()).filter(x => x.organizationId === t && x.executionId === id),
    saveOccurrence: async (item: import("../../../src/features/ai-intelligence/domain/types").CitationOccurrence) => { const key = `${item.executionId}:${item.citationPosition}`; if (occurrences.has(key)) return null; occurrences.set(key, item); const source = Array.from(sources.values()).find(x => x.id === item.sourceId)!; source.occurrenceCount += 1; source.lastSeenAt = item.createdAt as string; return item; },
  } as unknown as CitationIntelligenceRepository;
  const execution = { id: crypto.randomUUID(), organizationId: tenantA, promptId: crypto.randomUUID(), promptVersion: 1, resolvedPromptText: "Which sources support this answer?", variablesValues: {}, status: "succeeded" as const, provider: "openai", model: "gpt-test", responseOrigin: "live" as const, responseText: "Check https://wikipedia.org and https://secure-site.com for references.", attempts: 1, maxAttempts: 1, executedAt: new Date().toISOString(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const executionRepo = { findExecutionById: async (t: string, id: string) => t === execution.organizationId && id === execution.id ? execution : null } as unknown as PromptIntelligenceRepository;
  const service = new CitationIntelligenceService(repo, brandRepo, compRepo, {} as AIVisibilityAuditRepository, executionRepo);

  const testBrand: Brand = {
    id: "brand-test-888",
    organizationId: tenantA,
    name: "Rasha Gostar",
    website: "https://secure-site.com",
    audit: {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: "test",
      updatedBy: "test",
      version: 1
    }
  };

  const testCompetitor: Competitor = {
    id: "comp-test-888",
    organizationId: tenantA,
    name: "CompetitorX",
    domain: "external-competitor.com",
    status: "active",
    classification: "direct",
    monitoringStatus: "enabled",
    audit: {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: "test",
      updatedBy: "test",
      version: 1
    }
  };

  try {
    // 0. Setup brand & competitor in Tenant A Context
    await TenantContextManager.runWithTenantContext(tenantA, "usr-test-1", "ctx-setup", async () => {
      await brandRepo.save(testBrand);
      await compRepo.save(testCompetitor);
    });

    // 1. URL Normalization
    console.log("▶ TEST: URL Normalization and UTM query stripping...");
    const norm1 = service.normalizeUrl("https://WWW.SECURE-SITE.com/About/?utm_source=news&gclid=123");
    assert.strictEqual(norm1, "https://secure-site.com/About");

    const norm2 = service.normalizeUrl("http://wikipedia.org/");
    assert.strictEqual(norm2, "http://wikipedia.org/");
    console.log("  ✅ Normalization verified.");

    // 2. Extensible Classification
    console.log("▶ TEST: Rule-based Citation Classification...");
    const class1 = service.classifyDomain("secure-site.com", testBrand, [testCompetitor]);
    assert.strictEqual(class1, "owned");

    const class2 = service.classifyDomain("external-competitor.com", testBrand, [testCompetitor]);
    assert.strictEqual(class2, "competitor");

    const class3 = service.classifyDomain("mimes.gov", testBrand, [testCompetitor]);
    assert.strictEqual(class3, "government");

    const class4 = service.classifyDomain("unicef.org", testBrand, [testCompetitor]);
    assert.strictEqual(class4, "third_party");
    console.log("  ✅ Classification rules verified.");

    // 3. Quality & Authority Evaluations
    console.log("▶ TEST: Quality and Authority Evaluations...");
    const qual = service.evaluateCitationQuality("https://secure-site.com/deep-guide", "Rasha Gostar is cited here", testBrand);
    assert.strictEqual(qual >= 50 && qual <= 100, true);

    const auth = service.evaluateCitationAuthority("mimes.gov", "government");
    assert.strictEqual(auth, 95);
    console.log("  ✅ Evaluations verified.");

    // 4. Idempotent Discovery
    console.log("▶ TEST: Idempotent Discovery (Rerun yields no duplicate occurrences)...");
    await TenantContextManager.runWithTenantContext(tenantA, "usr-test-1", "ctx-discovery", async () => {
      const firstRun = await service.discoverCitationsFromExecution(tenantA, execution.id);
      assert.strictEqual(firstRun.length, 2);
      assert.strictEqual(firstRun[0].executionId, execution.id);
      assert.strictEqual(firstRun[0].promptText, execution.resolvedPromptText);
      const secondRun = await service.discoverCitationsFromExecution(tenantA, execution.id);
      // Unique index on database / Map should block duplicate saves, yielding empty or skipped additions
      assert.strictEqual(secondRun.length, 0); // No new duplicates saved successfully
    });
    console.log("  ✅ Discovery Idempotency verified.");

    // 5. Multi-Tenant Isolation Boundaries
    console.log("▶ TEST: Multi-Tenant Zero-Trust Isolation for Citations...");
    try {
      await TenantContextManager.runWithTenantContext(tenantB, "usr-test-2", "ctx-isolation", async () => {
        // Tenant B trying to retrieve Tenant A's citation sources
        await new CitationIntelligenceRepository().findSources(tenantA);
      });
      throw new Error("Failure: Tenant B bypassed tenant isolation checks on sources!");
    } catch (err: unknown) {
      const error = err as Error;
      assert.strictEqual(error.name, "TenantContextViolationException");
      assert.strictEqual(error.message.includes("Cross-tenant operation blocked"), true);
    }
    console.log("  ✅ Tenant isolation verified.");

    console.log("=========================================================================");
    console.log("✅ ALL AI CITATION INTELLIGENCE TESTS PASSED SUCCESSFULLY!");
    console.log("=========================================================================");

  } catch (err) {
    console.error("❌ Test Suite failed:", err);
    throw err;
  }
}

// Support executing directly
if (require.main === module) {
  runCitationIntelligenceTests()
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error("Test execution failed:", err);
      process.exit(1);
    });
}
