# Website Operation and Optimization Scope Mapping

**Status:** Stage 3 inventory and domain mapping — owner-aligned revision, 2026-12-05  
**Canonical contract:** [Workspace–Website Domain Contract](./WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md)  
**Baseline:** `main@54cafdc7813b2581130764e9c739091e1cd1923e`

This document maps the operation and result shapes that exist in the repository. It distinguishes Website-scoped work from Brand-scoped intelligence, infrastructure jobs, source ingestion, and derived outputs. A name that sounds like an operation is not enough to make a record an OperationRun.

## 1. Decisions

1. OXENN has no Project domain entity. `websites` is the direct managed Website model.
2. A Workspace may own zero or one Website. Signup creates the Workspace first; the Website is connected later through **My Brand**. Once present, the Website belongs to exactly one Workspace and Pages remain children of that Website.
3. Website-scoped OperationRun v1 targets one verified Website and exactly one immutable Optimization Scope.
4. Brand is a distinct business-context entity owned by the same Workspace. Brand-only operations remain outside Website/Page scope unless their verified consumer explicitly targets the managed Website or Page.
5. Preserve capability-specific execution and result records. A shared run identity may connect them; it must not erase specialized payloads, provider details, worker leases, state machines, or provenance.
6. A retry is an attempt of the same accepted job/run. A user-requested re-run is a new invocation.
7. `documentId` remains a server-owned source-document identity. It is not an OperationRun ID, Page ID, or Website ID.
8. Website `domain` and `normalized_url` are immutable after creation. Repository/API updates and a mandatory PostgreSQL guard must both reject changes, including direct SQL updates.
9. No schema, migration, runtime, database, provider, or UI change is authorized by this mapping.

## 2. Classification rules

| Classification | Meaning |
|---|---|
| Website-scoped operation | Has a verified managed Website target. Eligible for the Website OperationRun + Optimization Scope contract. |
| Brand-scoped operation | Targets a Brand, Prompt, entity, or AI-visibility context without a verified Page target. It remains inside the owning Workspace and receives no fabricated Page ID. |
| Execution detail | A feature-specific worker/job record that performs or tracks part of an operation. It is not automatically a second OperationRun. |
| Definition / schedule | Configuration for future or recurring work. It is not an execution. |
| Result / evidence | Data produced by an execution. It retains source provenance and attribution to the originating Workspace, Website, Brand, or run. |
| Infrastructure / transient | Queue, cache, local in-memory job, or worker detail. It is not a durable customer-facing OperationRun. |
| Not yet durable | A route/service returns output, but no verified durable run/result source of truth exists. |

## 3. Website-scoped operation mapping

| Candidate operation | Existing execution / entry point | Existing result and provenance path | Website / Page binding today | Scope v1 decision | Mapping status |
|---|---|---|---|---|---|
| `website_discovery` | `POST /api/v1/crawl` → `CrawlOrchestrator.submit/execute` → `crawl_jobs` | `crawl_results` belongs to `crawl_jobs`; normalized provider result contains crawled documents | Request and `CrawlRequest` contain tenant + URL, not canonical `websiteId` or Page IDs. Result is not materialized as canonical `pages` records in this path. | `whole_website` only after submitted URL resolves to the Workspace's sole managed Website. | First integration candidate. Durable job exists, but Website ownership and canonical Page materialization are not wired. |
| `site_architecture_analysis` | `SiteArchitectureAnalyzerService.analyzeArchitecture(organizationId, websiteId, input)` | Returns findings and crawl-depth metrics; finding domain type includes `websiteId` | Service receives Website ID and a Page array, but does not prove every Page belongs to that Website or that the array is the complete eligible inventory. | `whole_website` only when server resolves the authoritative Website and complete eligible Page inventory. | Website-aware domain service; input validation and durable attribution remain blockers. |
| `aeo_page_analysis` | `AeoContentIntelligenceService.executeAnalysis(organizationId, pageId)` | Intended AEO analysis plus Page-associated FAQ opportunities and KG alignments | Explicit Page ID; the Page's Website is available through the Page model, but the invocation does not retain shared run/scope identity. | `single_page`. A future batch operation may use `selected_pages` after validating and freezing the full unique Page set. | Strongest single-Page fit; persistence contract mismatch must be resolved first. |
| `technical_audit` | `POST /api/v1/optimization/technical` accepts `url` and `pagesToAnalyze` | `technical_audits` stores summary scores, issues, and metrics | Raw URL and Workspace only; no Website or Page IDs. `pagesToAnalyze` is a processing budget, not a declared Scope. | Initially `whole_website` after URL → managed Website resolution. Partial processing belongs in the resolved target manifest. | Not yet Website-bound or durably represented as a run. |
| `premium_audit` | `POST /api/v1/audit/premium` accepts `url` and `depth` | `premium_audits` stores a completed summary | Raw URL and Workspace only; no Website or Page IDs. Depth is a work limit, not a Scope declaration. | Initially `whole_website` after URL → managed Website resolution. Page modes require Page IDs, not URL-only inference. | Not yet Website-bound; route persistence SQL also disagrees with canonical schema. |
| `competitive_analysis` | `POST /api/v1/analysis/competitive` accepts `userUrl` plus external `competitorUrls` | `competitive_analyses` stores comparison, gap, advantage, and opportunity payloads | Customer URL is not resolved to a Website ID. Competitor URLs are external benchmark inputs, not customer Pages. | `whole_website` for the customer's managed Website after resolution. Competitor URLs remain external comparison inputs and never enter the customer's Page target set. | Conditional Website-scoped candidate; no durable execution record or Website link today. |
| `monitoring_check` | `monitoring_configs` defines recurring checks; the worker/check path must be resolved before treating each execution as a durable operation | `crawl_snapshots` and `monitoring_alerts` reference the config and a Crawl Job | The config has `websiteId`, but `targetUrl` does not yet distinguish whole-Website from single-Page or custom URL semantics; the Crawl Job does not retain the monitoring config ID. | **Unresolved — no scope may be activated** until target semantics and the config→execution identity are explicit and validated. | Deferred candidate. A schedule is a definition, not a run; each actual check needs a distinct invocation identity and durable provenance. |

### Scope constraints

- `whole_website` is the natural initial-discovery scope. Crawl limits, time budgets, and actual fetched Page count do not silently narrow the authorized scope; actual work belongs in the resolved target manifest.
- `single_page` requires one existing `pages.id` owned by the same Website and Workspace.
- `selected_pages` requires an explicit unique set of existing Page IDs from the same Website and Workspace. A one-Page set normalizes to `single_page`.
- A URL is not a Page identity. URL-only endpoints must resolve the URL to the Workspace's canonical managed Website before creating a Website-scoped run.
- A Website-scoped run cannot span Workspaces or Websites.

### Workspace–Website lifecycle constraints

- The relationship is **zero or one Website per Workspace**. A Workspace created at signup may validly have no Website; its first Website is connected later through **My Brand**.
- First Website creation and any required initialization run atomically against the already-existing Workspace. Failure rolls back Website-related writes but does not remove or invalidate the Workspace.
- A Website soft delete does not release the Workspace's unique Website slot. A replacement Website is forbidden. Recovery is allowed only by restoring that same row for its owning Workspace, preserving `id`, `domain`, and `normalized_url`; restore must be explicit, tenant-scoped, and idempotent, and must not implicitly restore independently deleted Pages.
- Until a tenant-scoped restore operation exists in the repository/API, user-facing Website soft deletion must not be exposed.
- The Website's `domain` and `normalized_url` are immutable after creation. Repository/API operations and a mandatory PostgreSQL guard must reject changes, including direct SQL updates.

## 4. Brand-scoped operations

| Operation / capability | Existing execution or source records | Related outputs | Why no Page Scope is assigned |
|---|---|---|---|
| `prompt_execution` | `prompt_definitions` is a reusable Brand-linked definition; `prompt_schedules` is recurring configuration; `prompt_executions` is an actual prompt/model execution | `position_observations` and related evidence | The prompt is Brand/Workspace context. Keep it tenant-isolated; do not invent a Page target. |
| `brand_visibility_audit` | `AIVisibilityAuditEngine.executeAudit(organizationId, brandId)`; intended aggregate in `ai_visibility_audits` with child audit prompts | Audit responses, analysis, and evidence summary | The target is a Brand identity. |
| `brand_observation` | `ObservationService.processObservation` uses a Prompt and AI Engine | `ai_observations`, `brand_mentions`, and `citations` | These are Brand/Prompt observations and extracted evidence. |
| `aeo_brand_insight` | `POST /api/v1/audit/aeo-insight` accepts a brand/entity name and reads KG/embedding context | Returns recommendations; no corresponding durable run/result record is established by this route | It is Brand/Entity intelligence rather than a Page operation. |
| Brand intelligence / recommendations | Services consume Brand, Entity, AI observation, and competitor context | Brand associations, recommendation observations, visibility scores, and related records | These are Brand-level intelligence. The data remains owned by the same Workspace. |

**Decision:** Do not add a nullable or fabricated Page ID to Brand-only records merely to make them fit a Website-scoped run. If durable shared run identity is later required for Brand-only operations, define it separately. The records remain within the Workspace boundary.

## 5. Supporting records and infrastructure

| Existing family | Classification | Required treatment |
|---|---|---|
| `crawl_jobs.attempts`, leases, heartbeats, provider fallback | Execution detail | Keep under the same accepted Crawl Job / future OperationRun. Do not count retries as new user runs. |
| `monitoring_configs` | Definition / schedule | A recurring Website monitoring definition, not a run. |
| `crawl_snapshots`, `monitoring_alerts` | Result / evidence | Attribute to the Website and the monitoring execution/configuration that produced them. |
| `diagnostic_findings`, `faq_opportunities`, `kg_alignments`, `historical_metrics`, `visibility_scores`, `recommendations` | Findings and derived outputs | Preserve domain-specific identity and deduplication semantics; attach source run attribution where a verified run exists. |
| `DocumentIngestionService`, `document_embeddings` | Supporting ingestion and evidence | Preserve `documentId` as stable source identity. Link ingestion to a run only when it is actually part of that run. |
| `src/services/jobs` | Transient execution infrastructure | Its Map-backed repository is not a canonical durable run source. |
| Dashboard Reports page | UI placeholder / sample schedule data | No durable report-generation operation or report result contract is established. Future reports must cite source run IDs and evidence. |
| External competitor sources | External comparison inputs | Store only the required comparison references/results inside the customer's Workspace; never merge competitor Pages into the customer's Website inventory. |

## 6. Known schema/repository drift

The following findings from the reviewed mapping remain independent blockers and must be reconciled against the full migration history before implementation:

- AEO analysis schema and repository persistence do not currently agree on identifiers and result shape.
- Diagnostic finding schema and repository SQL use different field contracts.
- AI Visibility Audit: `ai_visibility_audits` declares target Brand/domain and dimension-score fields, while `AIVisibilityAuditRepository` expects Brand ID, metrics, prompt coverage, evidence summary, and version fields; failed writes can fall back to memory-backed records.
- Audit Prompts: the canonical `audit_prompts` declaration contains prompt text/category/weight, while repository writes expect `target_entity`, locale, status, response, analysis, and lifecycle fields that are not declared there.
- Premium Audit: the route writes `updated_at`, `created_by`, `updated_by`, and `version` columns absent from the canonical `premium_audits` declaration, and the save path can swallow persistence failure.
- Monitoring: `monitoring_configs.targetUrl` semantics and schedule→check identity remain unresolved; Crawl Jobs do not carry the monitoring config ID.
- Migration `0020_majestic_stark_industries.sql` and the current Drizzle schema declare the unconditional unique index `idx_websites_organization` on `websites(organization_id)` and the composite Page/monitoring_configs→Website ownership foreign keys. Migration 0020 also contains read-only preflight queries, but they are not a globally reliable fail-closed check: migration 0005 forces RLS, the supported production migrator is explicitly non-`BYPASSRLS`, and the runner sets no tenant context. The unique-index build and composite-FK creation/validation are the actual database enforcement and reject duplicate or cross-Workspace data. Verify those DDL failure paths under the supported migration identity in disposable PostgreSQL; see the RLS qualification in `WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md`. This is repository evidence only, not proof that any live database has been migrated or tested.
- Existing Workspace creation action creates an Organization without Website provisioning. This is consistent with the accepted lifecycle; Website connection happens later through My Brand, and first-Website creation must be atomic against that existing Workspace.
- Reports and some audit routes do not establish durable run identity and evidence provenance.

Resolve each conflict as its own evidence-backed task. Do not add a run FK to an unreconciled table. Any schema or migration change requires separate authorization and disposable PostgreSQL validation.

## 7. Initial Website Operation registry proposal

The following candidates have the strongest evidenced execution paths, subject to all listed readiness gates:

| Operation type | Initial scope | Gate before registry activation |
|---|---|---|
| `website_discovery` | `whole_website` | Resolve the submitted URL to the Workspace's sole Website; persist canonical Page inventory and target manifest. |
| `site_architecture_analysis` | `whole_website` | Load authoritative Website Page inventory server-side; prove every Page matches the run's Workspace and Website; reconcile finding persistence. |
| `aeo_page_analysis` | `single_page` | Validate Page ownership; reconcile AEO analysis and child-output schema contracts. |
| `technical_audit` | `whole_website` initially | Resolve URL to Website; define the actual processed Page manifest. Do not infer Page scope from a URL string. |
| `premium_audit` | `whole_website` initially | Resolve URL to Website; reconcile report persistence and identify the exact difference from technical audit. |
| `competitive_analysis` | `whole_website` for the customer's site | Resolve customer URL to Website; keep competitor URLs as external comparison inputs. |

Do not activate `monitoring_check` until target semantics and schedule-to-run lifecycle are settled. Do not register Brand prompt execution, Brand visibility audit, Brand/Entity insight, generic document ingestion, report generation, or labels without a verified execution path and target contract as Website-scoped run types.

## 8. Work required before Stage 3 closeout

1. Freeze this Website/Brand/Scope mapping. Do not introduce a Project abstraction.
2. Preserve Workspace creation as an independent signup step with zero Websites initially; connect the first Website later through **My Brand** in a transaction against the existing Workspace. The unconditional at-most-one Website index is already declared in migration 0020; verify it with disposable PostgreSQL acceptance tests rather than duplicating it.
3. Verify the composite Page/monitoring_configs→Website ownership constraints already declared in migration 0020 using positive/negative disposable PostgreSQL tests.
4. Finalize the operation type registry and Scope compatibility using the Website-scoped candidates above.
5. Settle `monitoring_configs.targetUrl` semantics and whether premium and technical audits are distinct capabilities.
6. Implement or explicitly defer durable run identity without weakening existing capability-specific result contracts.
7. Attribute results and evidence through a durable, Workspace-safe parent chain. Never accept a caller-supplied Website or Scope that conflicts with the run.
8. Keep Brand-only operations, ingestion identity, and any future cross-Workspace aggregation separate until their own contracts are approved.
9. Verify RLS, direct SQL integrity, background job context, and all positive/negative isolation tests in the disposable database.
10. Keep Platform Admin data separate from the Workspace domain; no Platform Admin record is a Website OperationRun.
