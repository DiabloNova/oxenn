# Brand → Project → Website Intelligence Architecture

**Record date:** 2026-11-30  
**Status:** Pre-implementation audit and target design; no runtime implementation or database migration in this PR  
**Repository baseline:** `main` at `a6b2a5f7fb23a03e66bfb894d956b9650b9f7bee`  
**Related work:** [PR #176 — My Brand profile](https://github.com/DiabloNova/oxenn/pull/176), [PR #177 — remove mock Brand provisioning](https://github.com/DiabloNova/oxenn/pull/177)

> This document is an evidence-based design record, not a claim that the target architecture already exists. The current repository and the two related PRs have been inspected separately. Both related PRs are still Draft/open and are not part of `main`.

## 1. Owner-approved domain decisions

The following hierarchy is the target product model:

- One **Brand** may own many **Projects**.
- Each **Project** belongs to exactly one **Brand**.
- One **Project** may own many **Websites**.
- Each **Website** belongs to exactly one **Project**.

A Project is an independent business/product/workstream entity, not a synonym for a Website. A Brand profile supplies the shared identity and context for its Projects; a Project identifies the specific offer or business initiative whose digital properties and competitors are being assessed.

The resulting ownership path is:

```text
Workspace
  └── Brand
       ├── Project A
       │    ├── Website A1
       │    │    └── Pages / Crawl runs / SEO evidence
       │    └── Website A2
       └── Project B
            └── Website B1
```

Brand identity must not be copied into every child record as an independently editable field. Where a report needs to preserve the identity as it existed when the analysis ran, it should retain a versioned Brand-context snapshot or version reference.

## 2. Executive audit result

The repository has useful building blocks for Brand, Website, Page, and secure crawling, but it does not yet implement the approved Brand–Project–Website ownership chain. Several current dashboard paths also manufacture example data or infer results without crawling the target sites.

**The safe next action is not to connect those outputs to a Brand immediately.** First the ownership model, crawl-to-Website association, evidence persistence, and analysis provenance need to be established. Otherwise the application can attribute one Project's pages or competitors to another Brand, or show simulated scores as measured results.

### Current-state inventory

| Area | Verified current state | Consequence |
|---|---|---|
| Brand | Canonical Drizzle `brands` records are Workspace-owned and include `canonical_domain`, aliases, properties, and version. | Brand exists, but its canonical model is not linked to Projects. |
| Project | No Project table, domain type, repository, or application service was found in the recursive `main` tree. | The approved intermediate ownership level is not implemented yet. |
| Website | Canonical `websites` records have `organization_id`, domain, normalized URL, and status; no `project_id`. | A Website is currently Workspace-scoped, not Project-scoped. |
| Page | Canonical `pages` records have `organization_id` and `website_id`, plus persisted page metadata and link counts. | Page can be associated to a Website, but the DB relation does not yet express the full Project ancestry. |
| Crawl | The acquisition engine has a secure, bounded, provider-neutral crawl job/result pipeline. Crawl requests/jobs are tenant-scoped and do not carry a Website or Project ID. | The crawler can collect real pages, but a result is not yet an owned Website baseline. |
| Competitor | Canonical `competitors` records are Workspace-owned, with a unique active domain per Workspace and no Brand/Project relationship. | Competitor sets cannot be safely separated between multiple Projects in the same Workspace. |
| Competitive analysis | `competitive_analyses` is Workspace-owned and stores URLs, scores, and JSON results without Project, Website, or Brand-version references. | Historical reports cannot be reliably attributed to one Project or reconstructed from evidence. |

## 3. Confirmed implementation risks

### 3.1 Brand profile PR #176 assumes one active Website per Workspace

The proposed My Brand action in PR #176 queries active Websites at Workspace scope and returns an ambiguous state when it finds more than one. It also compares a selected Brand's stored website domain to that single Workspace Website.

That is a defensible fail-closed rule for the old one-Website assumption, but it is not the final ownership model approved above. A Brand with multiple Projects and a Project with multiple Websites cannot be represented by treating one Workspace Website as the Brand's only Website.

**Required reconciliation before PR #176 is merged:** retain Brand profile identity at Brand scope, and move Website association to Project scope. Brand profile editing must not require one globally unique active Website per Workspace. A Project's Websites should be selected and managed in the Project context.

### 3.2 Brand Intelligence mock provisioning (PR #177)

On `main`, `src/app/actions/brand-intelligence.ts` auto-creates a fixed demo Brand when the Workspace has no Brand and persists synthetic baseline associations when none exist. It also implicitly chooses the first Brand when several are present.

PR #177 removes those behaviors, requires explicit Brand selection when multiple Brands exist, and adds regression tests. That PR is still Draft and is not merged; therefore this audit does not treat the correction as already live on `main`.

### 3.3 Technical SEO currently seeds demo Websites, Pages, and SEO signals

`src/app/actions/technical-seo.ts` resolves the literal domain `secure-site.com`. If the Website or Pages are missing, it creates a sample Website and sample Pages. It then builds SEO signals using `createMockPageSeoSignals`, including fixed sitemap, structured-data, link, and performance values, and persists derived findings.

This is not a real analysis of the user's selected Website. Those sample records and findings must not be attached to a real Brand or Project. The existing Technical SEO page calls this action without selecting a Website.

### 3.4 Site Architecture currently seeds a synthetic graph

`src/app/actions/site-architecture.ts` defaults to `secure-site.com`, creates sample Homepage and Blog Pages when none exist, and inserts a fabricated homepage-to-blog link before running the architecture analyzer.

The analyzer's orphan-page logic depends on the completeness of the graph. A partial crawl or an invented edge must not be presented as a complete internal-link graph. Real graph edges should come from collected page-link evidence, and orphan conclusions must disclose incomplete crawl coverage.

### 3.5 Competitive Analysis currently returns simulation, not measured comparison

`src/app/api/v1/analysis/competitive/route.ts` validates public URLs but explicitly does not crawl them. It then generates comparison values from a deterministic pseudo-random URL hash and uses mock Persian strengths, gaps, and opportunities when the LLM response is unavailable or invalid. It saves the resulting comparison in `competitive_analyses`.

The same route creates Workspace-scoped competitor records and silently selects `brandsRes.data[0]` for the radar path. The UI in `src/components/features/analysis/CompetitiveAnalysisPanel.tsx` accepts arbitrary manual URLs and does not select a saved Brand, Project, or Website from the profile hierarchy.

These outputs are not evidence-backed scores and must not be carried forward as measured historical results. A language model receiving only URLs cannot establish technical, content, or market metrics for pages it has not observed.

### 3.6 Canonical schema and older competitor repository contract need reconciliation

The canonical schema contract in `docs/database/canonical-data-contract.md` identifies `database/schema/index.ts` as the sole authoritative Drizzle schema and quarantines `database/schema/_legacy/` definitions.

In that authoritative schema, `competitors` uses fields such as `normalized_url`, `is_direct`, and `metadata`. The older `CompetitorRepository` implementation in `src/features/ai-intelligence/repositories/index.ts` maps and writes an alternate shape including `status`, `brand_name`, `classification`, `discovery_source`, and `discovery_evidence`.

This consumer/schema mismatch must be resolved against the canonical schema and generated migration history before adding Project relations. The non-authoritative object definition `database/schema/competitor.ts` must not be used to bypass the canonical Drizzle contract.

## 4. Reusable foundations that should be preserved

The new design should extend, not replace, the existing safe acquisition architecture:

- `src/features/acquisition/domain/contracts.ts` defines provider-neutral `CrawlRequest`, `CrawlResult`, and `CrawledDocument` contracts.
- `src/features/acquisition/application/orchestrator.ts` handles normalized requests, policy validation, deduplication, caching, job lifecycle, retries, leases, and persisted result references.
- `src/features/acquisition/infrastructure/providers/http-crawl-provider.ts` uses SSRF-safe fetching, bounded traversal, robots handling, and extracts same-origin links from HTML.
- `src/features/acquisition/infrastructure/providers/firecrawl/firecrawl-crawl-provider.ts` is an isolated optional provider adapter; provider SDK types do not cross into the domain.
- `src/features/acquisition/infrastructure/persistence/postgres/crawl-result-repository.ts` stores normalized crawl results under tenant context.
- `CrawledDocument` already carries fetched URL, status, content type, title, text/HTML, links, fetched timestamp, bytes, and crawl depth.

This pipeline is the preferred source of website observations. Do not introduce a second crawler or use the legacy campaign path to duplicate acquisition behavior.

## 5. Target domain and persistence design

This section defines a proposed design for review. It does not change the current database.

### 5.1 Core ownership

**Project**
- Primary key and Workspace ownership.
- Required `brand_id` referencing a Brand in the same Workspace.
- Project name, purpose/offer context, status, audit metadata, and optimistic version.
- A Project is the owner of its Websites and its competitor set.

**Website**
- Required `project_id`; Workspace ownership remains explicit for tenant isolation.
- Canonical origin/domain, normalized URL, status, and audit/version data.
- A Website belongs to one Project only. A Project can have multiple Websites.
- Website origin is the authoritative crawl boundary; the client does not choose an unrelated arbitrary URL during a Project analysis.

**Page**
- Remains owned by a Website and Workspace.
- Crawl-derived attributes must be traceable to a crawl result/document and capture time.
- Page uniqueness should be reconsidered as Website-scoped (for example, Website + normalized URL), with duplicate preflight before any index change.

### 5.2 Competitor identity and Project membership

A competitor domain may be relevant to more than one Project in the same Workspace. To avoid duplicating the competitor identity while preserving different competitor sets, use two concepts:

1. **Competitor identity** — Workspace-owned canonical domain/name, deduplicated by normalized domain within the Workspace.
2. **Project–Competitor membership** — a separate relation joining a Project to a competitor, carrying project-specific classification, inclusion/approval state, discovery source, evidence references, confidence, and monitoring preferences.

This keeps competitor selection and monitoring independent between Projects without putting an unvalidated free-form `brandId` into JSON metadata. The Brand for a competitor analysis is derived through the selected Project.

### 5.3 Crawl and analysis provenance

- A crawl job must be associated with a registered Website when it is initiated for dashboard intelligence. Its requested URL must remain within that Website's approved origin and crawl policy.
- The crawl result remains provider-neutral and tenant-protected. The association to the Website must be durable and validated; a cache hit must not silently change Website ownership.
- An analysis run links the selected Project, Website, crawl job/result reference, start/completion state, analyzer version, and evidence coverage.
- The Project is the source of the Brand relationship. Reports may preserve the Brand profile version or an immutable input snapshot used at analysis time, rather than duplicating independently editable Brand ownership.
- Findings link to the analysis run and the source Page/document/evidence that supports them.
- A missing signal remains `not measured` or `unavailable`; it must not be replaced with a plausible-looking default number.

### 5.4 Link graph and crawl completeness

The current crawl result contains per-document link URLs, while the Page table stores counts but no durable, independently queryable page-link edge table. The implementation phase should persist normalized links with their source Page, target URL, internal/external classification, anchor text/rel attributes where collected, and crawl observation.

An architecture run must record:
- selected Website and root origin,
- number of pages requested, fetched, skipped, and failed,
- crawl depth and limits,
- whether the result is partial,
- link extraction coverage,
- the timestamp and crawl result reference.

Do not label a page an orphan solely because no inbound edge was found in an incomplete crawl. Findings must distinguish “no inbound links observed in this crawl” from “verified orphan in a complete crawl”.

### 5.5 Tenant and relational integrity

All new records remain Workspace-owned and RLS-protected. Where a child refers to multiple parents, use composite tenant-safe foreign keys, matching unique parent keys and indexes. In addition, enforce Project ancestry:
- Project.Brand must be in the same Workspace.
- Website.Project must be in the same Workspace.
- Page.Website must be in the same Workspace.
- CrawlJob.Website and AnalysisRun.Project/Website must be consistent; an AnalysisRun Website must belong to its Project.
- ProjectCompetitor.Project and Competitor identity must share the same Workspace.

Use database constraints as the final integrity boundary, with application checks for clear errors. Tenant RLS alone does not prove that two same-tenant IDs belong to the same Project.

## 6. Evidence, scoring, and historical-data rules

1. **Observed facts** must refer to a real fetched page, response, provider observation, user-approved source, or other traceable evidence.
2. **User-provided facts** remain distinguishable from extracted facts and inferred values.
3. **Inferences and hypotheses** must be labeled and carry confidence plus the evidence used.
4. **Simulations** must be explicitly presented as simulations, never as audit measurements.
5. **Numeric scores** require a documented formula, input coverage, version, and evidence references. If coverage is insufficient, return an unavailable/partial state rather than a fabricated score.
6. LLM output may summarize or classify supplied evidence; it must not invent HTTP measurements, crawl coverage, backlink counts, ranking positions, or competitor performance.
7. Existing synthetic `secure-site.com` records, demo findings, pseudo-random comparisons, and other uncertain historical data must not be automatically assigned to a Brand or Project. Keep them unassigned/unverified until a separate, evidence-backed reconciliation is approved.

## 7. Ordered implementation plan and gates

The order below is intentional. Each gate is independently reviewable; later steps must not bypass earlier ownership or evidence requirements.

| Order | Workstream | Required result | Gate before proceeding |
|---|---|---|---|
| 0 | Contain current synthetic-data producers and reconcile the two Brand PRs | Review PR #177's Brand Intelligence guard; reconcile PR #176's single-Website Workspace assumption; fence Technical SEO, Site Architecture, and Competitive Analysis mock writers so they cannot persist or present simulations as measured customer results while their evidence pipelines are built. | Regression tests prove no demo Website/Page/association/analysis rows or fake scores are written; UI communicates unavailable/not-yet-measured states; CI green. No merge/deploy without separate approval. |
| 1 | Project domain foundation | Project entity, canonical Drizzle table, repository/service/actions, Brand ownership checks, tenant RLS, indexes, and isolation tests. | Disposable DB migration rehearsal, data preflight, generated schema/migration parity, positive and negative isolation tests. |
| 2 | Website-to-Project ownership | Website selector/listing scoped to Project; website registration/edit/archive and unique-origin rules; same-tenant composite FK. | Existing Websites are inventoried; ambiguous ownership remains unassigned for explicit reconciliation. |
| 3 | Crawl-to-Website association | Reuse Acquisition; bind submitted crawl to the registered Website; persist job/result association; handle cache/dedup safely. | URL-origin boundary tests, tenant/project mismatch tests, partial/failure lifecycle tests. |
| 4 | Page and evidence persistence | Persist real crawled Pages and link observations; record provenance, timestamps, crawl limits, and result references. | Idempotent upsert tests, Website-scoped uniqueness preflight, real-link graph fixtures. |
| 5 | Technical SEO and Site Architecture | Remove all fixed demo Website/Page/signal paths; derive findings only from captured evidence; represent missing/unmeasured signals and incomplete coverage. | Regression tests prove no seeded records, no fabricated signals, no false orphan conclusions. |
| 6 | Project-scoped competitor discovery | Reconcile Competitor repository against canonical Drizzle schema; preserve Workspace identity and add Project membership/evidence. Discover from real crawls and other explicit sources; require human confirmation where confidence is insufficient. | Project isolation tests, domain normalization tests, approval/evidence tests, no cross-Project contamination. |
| 7 | Evidence-backed Competitive Analysis / Radar | Compare the selected Project's Website with approved Project competitors using comparable, measured inputs; document formulas and coverage. | No pseudo-random scoring; no URL-only analysis; history is tied to a Project, Website, crawl evidence, and analyzer version. |
| 8 | Supporting Brand documents | Add a structured file/evidence catalog attached to Brand and, where relevant, Project; retain source, ownership, file hash, extraction status, review state, and deletion/audit controls. | File ownership and access tests; safe upload/scanning and deletion policy; no automatic trust of extracted claims. |

## 8. Migration and backfill policy — design only

No migration file or database operation is part of this PR.

When implementation is separately authorized:
- Add the new Drizzle declarations first, then generate migrations with the repository's configured `pnpm db:generate` workflow. Do not hand-edit the generated journal or migration output.
- Add new ownership columns as nullable first where old rows exist; perform read-only preflight queries for duplicate domains, missing parents, cross-tenant links, and ambiguous Website ownership.
- Never choose the first Brand or Project as a backfill default.
- Backfill only relationships that can be proven from existing source data. Keep ambiguous historical Websites, competitors, analyses, and crawl jobs unassigned and report counts for manual reconciliation.
- Add composite constraints only after the preflight establishes that existing rows satisfy them; abort the migration on violations rather than silently reassigning or deleting records.
- Rehearse against a disposable PostgreSQL database and run the repository's isolation suite before production approval.
- Production migration, backfill, and deployment require separate explicit authorization and an approved rollback/recovery plan.

## 9. Explicit non-goals of this audit PR

- No database schema edits, SQL migration, backfill, or live database query.
- No changes to the behavior of the existing SEO, Site Architecture, Competitive Analysis, or crawl endpoints.
- No merge or deployment of PR #176 or PR #177.
- No automatic assignment of old Website, competitor, or analysis records.
- No activation of mock metrics or demo fallbacks as real data.
- No attempt to create a Project by overloading Workspace, Brand `properties`, or Competitor metadata.

## 10. Source files inspected

The findings above were checked against the repository's current code/schema and the named open PR branches:

- `docs/database/canonical-data-contract.md` — canonical Drizzle source and legacy-schema quarantine.
- `database/schema/index.ts` — `brands`, `websites`, `pages`, `competitors`, `competitive_analyses`, `crawl_jobs`, and `crawl_results` declarations.
- `src/features/acquisition/domain/contracts.ts`
- `src/features/acquisition/application/orchestrator.ts`
- `src/features/acquisition/infrastructure/providers/http-crawl-provider.ts`
- `src/features/acquisition/infrastructure/persistence/postgres/crawl-result-repository.ts`
- `src/features/ai-intelligence/repositories/index.ts`
- `src/features/ai-intelligence/domain/types/index.ts`
- `src/features/ai-intelligence/services/site-architecture-analyzer-service.ts`
- `src/app/actions/technical-seo.ts`
- `src/app/actions/site-architecture.ts`
- `src/app/api/v1/analysis/competitive/route.ts`
- `src/components/features/analysis/CompetitiveAnalysisPanel.tsx`
- `src/app/[locale]/dashboard/seo/technical/page.tsx`
- PR #176 branch: `src/app/actions/brand-profile.ts` and the My Brand UI/contracts.
- PR #177 branch: Brand Intelligence mock-fallback removal and regression tests.

The historical Website/Page repository alignment note was also reviewed. Its recorded remaining DB-level same-Workspace Website/Page constraint is still relevant; the canonical schema currently has a single-column Page-to-Website FK.

---

**Owner-approved cardinality is treated as fixed:** Brand 1:N Project and Project 1:N Website. The next review should focus on the supporting design choices (Project fields/lifecycle, competitor identity versus Project membership, crawl/analysis retention, and Brand/Project document ownership), not reopen those relationships. This design does not authorize a migration or production operation.
