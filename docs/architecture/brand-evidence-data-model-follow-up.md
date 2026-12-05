---
visibility: internal
---

# Brand Evidence, Project, Crawl, and Supporting Document Architecture

**Status:** Audit and design only  
**Prepared:** 2026-11-30  
**Operational database changes:** None  
**Production deployment:** None

## 1. Purpose

This note records the data-integrity gaps discovered while connecting the permanent Brand Profile to downstream intelligence. The goal is to prevent sample data, Workspace-wide records, or inferred relationships from being presented as evidence for a specific Brand.

The existing Brand Profile work establishes a reviewed identity and a Workspace-scoped website check. It does not, by itself, establish the durable Brand-to-Project-to-Website relationships or document/crawl provenance needed by downstream systems.

## 2. Verified repository findings

### 2.1 Brand Intelligence and Citation

The previous onboarding paths could create a sample Brand, semantic associations, citation sources, and occurrences during dashboard reads. The current Brand Intelligence changes stop that write-on-read behavior, require a reviewed Brand identity, require explicit Brand selection in multi-Brand workspaces, and calculate only metrics supported by attributable observations. The Brand Profile selector remains available after a profile is loaded, and switching Brands requires confirmation before discarding an unsaved draft.

Known old Rasha Gostar association rows are filtered from both the displayed association list and metric inputs through one shared predicate. They are not deleted because legacy rows do not contain trustworthy provenance that would prove they are safe to remove.

### 2.2 Prompt Intelligence

The getPromptDefinitionsAction read path previously inserted a default Rasha Gostar / CompetitorX prompt when a Brand had no templates. This read path is now read-only and returns an empty list when no user-created prompt exists. Prompt creation remains an explicit action.

### 2.3 Site architecture, Technical SEO, and AEO

The following current code paths still contain mock data or write-on-read behavior and must not be treated as production evidence:

- src/app/actions/site-architecture.ts creates a default secure-site.com website, synthetic Home/Blog pages, and a hard-coded internal link when no website/pages are found.
- src/app/actions/technical-seo.ts constructs mock SEO signals, refers to secure-site.com and Rasha Gostar, and can persist synthetic Website/Page records and findings.
- src/app/actions/aeo-content-intelligence.ts seeds synthetic secure-site.com pages when none exist, then executes AEO analysis.
- src/features/ai-intelligence/services/aeo-content-intelligence-service.ts synthesizes page text and question universes, chooses the first Brand implicitly, has a Rasha Gostar fallback, and persists analyses with mock provider metadata and fixed confidence/latency values.

These paths require separate guards and evidence-backed replacements. Merely passing a Brand ID to them would not make their underlying synthetic evidence genuine.

### 2.4 Competitive Analysis

src/app/api/v1/analysis/competitive/route.ts currently derives deterministic pseudo-random values and sample recommendations rather than running the website crawl/analysis pipeline. It may create candidate competitor rows and has a first-Brand selection path. The UI's loading copy describes crawling, but this endpoint does not use the production CrawlOrchestrator.

A real acquisition framework already exists under src/features/acquisition. /api/v1/crawl submits tenant-scoped CrawlJobs and CrawlResultRepository stores CrawlResult documents. The current path does not yet create Brand/Project/Website-linked Page records or a verified competitor comparison from those results.

CompetitiveRadarService can represent unavailable values as null, but its inputs are existing findings/observations; it is not itself a crawl or evidence-ingestion pipeline. Its score API currently returns unavailable rather than inventing an aggregate score. The existing `competitive_analyses` table remains in the schema for now, but because this route no longer reads or writes it, the generated Reference Matrix correctly classifies it as an orphan-table legacy candidate until a real evidence pipeline consumes it.

### 2.5 Supporting documents

The Brand Profile upload currently sends extracted text to /api/v1/ingest/document. The vector ingestion path stores chunks/embeddings; it does not retain the original binary file as a managed attachment. The visible uploaded-name list is local component state, not a persistent registry. The existing document identity is derived from a filename at Workspace scope, which is not safe when two Brands upload files with the same name.

A persistent list, secure download/removal, replacement, and Brand-scoped retrieval cannot be implemented correctly by changing only the UI or adding a brandId filter in one query. The document needs an explicit owner and provenance record, and every retrieval path must respect that owner.

## 3. Target relationship model

The approved domain direction is:

- Each Brand can own multiple Projects.
- Each Project belongs to exactly one Brand.
- Each Workspace has exactly one Website. A soft-deleted Website continues to occupy that Workspace's unique Website slot; creating a replacement Website or changing the existing Website's domain is not permitted by the current product contract.
- Projects may reference the Workspace's Website as their analysis scope, but they must not create independent Website rows or imply that a Project can own multiple Websites.

Recommended normalized relationships:

1. projects: tenant key, brand_id (required FK), optional website_id reference to the Workspace's single Website using a tenant-aware composite foreign key, project identity/status, audit and version fields.
2. websites: tenant key and a permanent unique organization/workspace ownership constraint that includes soft-deleted rows; canonical domain/origin, crawl/analyze status, audit and version fields. Do not add a required project_id ownership FK that would permit multiple Website rows per Workspace.
3. brand_competitors: explicit Brand-to-Competitor association, including status, discovery/approval provenance, source, and review metadata. This avoids treating one Workspace-wide competitor list as belonging to every Brand.
4. brand_documents: durable document registry with tenant key, brand_id FK, opaque object-storage key, original filename, media type, byte size, checksum, lifecycle status, uploaded-by, timestamps, and version.
5. document chunks/embeddings: each chunk must reference a stable brand_document_id (and tenant key); retrieval must be filtered by the same Brand/document scope. The original binary remains in object storage, not in vector metadata.
6. Crawl identity: each crawl job/result must be explicitly associated with the Website and therefore its Project and Brand. The result's captured URL, final URL, timestamp, provider, status, and content hash remain traceable to the corresponding crawl job.

The physical design must use composite tenant-aware foreign keys/constraints and Row-Level Security policies consistent with the repository's existing isolation model. Database migrations should include indexes and uniqueness rules that match the canonical URL/domain identity and soft-delete behavior.

## 4. Evidence and attribution rules

- A Brand Profile field is not automatically crawl evidence. User-entered values, extracted website facts, inferences, and unknown legacy data retain distinct provenance.
- A crawler result becomes a Page observation only after it is validated against the exact Website origin and attached to its Website/Project/Brand.
- Competitor comparisons require an explicitly associated and reviewed competitor set for the selected Brand.
- Citation sources are "owned" only when their normalized host matches the selected Brand website (including valid subdomains); Workspace membership alone does not establish ownership.
- An empty evidence set is an empty state, not a reason to create sample websites, pages, prompts, citations, scores, or alerts.
- Legacy data without trustworthy owner/provenance is not auto-assigned to a Brand based on filename, domain similarity, or the fact it shares a Workspace. It must be reviewed or remain unassigned.
- Deletion of a supporting document must remove/disable its searchable chunks transactionally or through an idempotent deletion workflow, and must not delete chunks for another Brand that uploaded a same-named file.

## 5. Current Brand Intelligence measurement semantics and limitations

The current authority metrics are evidence-gated, but they are not statistically calibrated probabilities or validated predictions:

- Recommendation presence is a rule-based ratio over the stored recommendation observations for the selected Brand.
- Citation support is the arithmetic mean of the stored authority scores for owned-domain citation sources.
- Association strength is a frequency heuristic based on average occurrence count, multiplied by ten and capped at 100.
- The aggregate renormalizes the configured component weights over the components that have data. Its value is therefore a product heuristic, not a population-level or predictive estimate.
- `measurementStatus: "measured"` means at least one component had data; it does not mean the sample is statistically sufficient or independently validated.
- Confidence values must not be presented as calibrated probabilities unless a separate validation and calibration process establishes that interpretation. The UI and investor-facing material must distinguish observed counts, heuristic scores, and unknown values.

The current formulas should remain explicitly documented as provisional until Oxenn has a representative labeled evaluation set, defined denominators, and repeatable validation criteria. Do not silently change score weights or introduce fabricated evidence to make the metrics appear complete.

## 6. Safe implementation sequence

1. Complete mock-path containment: make the Site Architecture, Technical SEO, AEO, and Competitive dashboards return an explicit "evidence not connected/insufficient" state rather than generating or persisting sample data. Add action/service tests that assert no write occurs on an empty profile.
2. Schema and repository design: implement the normalized Brand–Project–Website, Brand–Competitor, Brand–Document, and Website–CrawlJob relationships with tenant-aware constraints and RLS. Do not reuse filename as a primary identity.
3. Migration rehearsal: inventory and classify existing Websites, Pages, Competitors, embeddings, crawl results, and legacy mock rows. Produce a conflict/unassigned report. Do not silently backfill ambiguous records.
4. Sandbox backfill rehearsal: execute only on an isolated non-production copy, validate counts, ownership, constraints, RLS, and rollback.
5. Crawl-to-observation pipeline: transform validated CrawlResult documents into persisted Page/SEO observations with clear provenance and idempotency. Keep failed/partial crawls explicit.
6. Brand-scoped analytics: connect AEO, Technical SEO, Site Architecture, Citation, Prompt, and Competitor analysis to the selected Brand's reviewed profile and associated Website/Project data. Unavailable metrics remain null.
7. Supporting-document management: add upload registry, object-storage retention, persistent listing, secure download, delete/replace actions, and Brand-scoped chunk retrieval. Verify isolation with two Brands in the same Workspace uploading identical filenames.
8. UI activation: expose each feature only when its required inputs/evidence exist; otherwise show an actionable empty state and never imply an analysis ran.

## 7. Explicit non-actions in this package

- No production database migration was executed.
- No database schema was changed by this audit note.
- No legacy data or embeddings were deleted, rewritten, or auto-assigned.
- No production deployment or PR merge was performed.

The next implementation package should begin with mock-path containment and the schema/repository design, followed by a migration rehearsal on an isolated database. Citation attribution in multi-Brand workspaces also remains deliberately conservative: until a selected Brand ID is propagated through the observation-to-citation pipeline, the system must not infer ownership from an arbitrary first Brand. The supporting-document UI should not claim persistent file management until the registry and object-storage lifecycle exist.
