# Search Intelligence Platform — Authorized Execution Plan

**Repository:** DiabloNova/oxenn  
**Execution branch:** feat/search-intelligence-platform-2026-12-17  
**Base branch:** main  
**Base commit:** 8517bae5e5cd2a67ace3109a388b2204d64120c7  
**Authorization:** Explicit owner authorization in the current ChatGPT task on 2026-12-17  
**Status:** IN PROGRESS  
**Product scope:** Existing independent SEO, AEO, and GEO services within the approved OXENN MVP

## 1. Objective

Turn OXENN's existing SEO, AEO, and GEO capabilities into a coherent, evidence-grounded, Persian-native Search Intelligence product. Reuse and improve existing domain services, provider adapters, acquisition/crawl infrastructure, tenant boundaries, evidence stores, dashboard shell, and navigation. Do not create a parallel product or duplicate existing capability owners.

The product must be useful to a standalone customer who has a registered account and a valid service-specific entitlement. It must not require a complete Product Intelligence Profile or purchase of another service.

## 2. Product and measurement boundaries

- **SEO:** website crawlability, indexability, technical/on-page quality, structured data, and measurable search performance where a verified source is connected.
- **AEO:** whether scoped content is clear, complete, structured, attributable, and capable of answering explicit user questions; plus observed answer-surface behavior only where an approved, functioning provider is available.
- **GEO:** observable brand/entity representation in supported generative discovery/answer surfaces, including mentions, inclusion, citations, and factual consistency, using repeatable, versioned query samples.
- Shared raw evidence may be referenced across services only when tenant, purpose, consent, and provenance rules permit. Metrics must have one canonical owner; no double counting.
- No aggregate SEO/AEO/GEO score unless metric comparability, missing-data policy, weighting, and interpretation are explicitly justified and tested.
- UNKNOWN, NOT_PROVIDED, NOT_APPLICABLE, ZERO, INCOMPLETE, FAILED, MOCK, HYBRID, and LIVE are distinct states. Missing data is never converted to zero or a fabricated baseline.
- Every material result identifies scope, source/provider, method, timestamp, locale, analyzer/prompt version, sample coverage, limitations, and evidence.
- Provider SDKs stay behind provider-neutral contracts. No hidden reasoning, model training data, or unobservable ranking factors may be claimed.
- Production behavior must fail closed or return an explicit unavailable/partial state when a required live provider is not configured. Mock/synthetic data is allowed only in isolated tests or clearly labeled development previews, never as a customer result.
- No autonomous external publishing, messaging, purchasing, or customer-asset modification. Recommendations remain reviewable; consequential actions require explicit customer approval.

## 3. Authorized work

### Phase 0 — Baseline and architecture reconciliation
- Revalidate branch/base, relevant source, routes, actions, schemas, migrations, provider registry, tests, and docs.
- Map current capabilities to PLANNED / PARTIAL / IMPLEMENTED / VERIFIED / LIVE / MOCK / HYBRID / UNKNOWN.
- Identify false-positive/fabricated metric paths and existing safe adapters.
- Preserve all unrelated work and migration history.

### Phase 1 — Evidence and analysis foundations
- Define shared, versioned evidence/result contracts where existing contracts do not already satisfy the need.
- Correct only proven synthetic fallback paths in the SEO/AEO/GEO service scope.
- Ensure provider and analyzer status, provenance, sample coverage, and failure states are explicit.
- Add deterministic Persian/English normalization and alias handling only where tests establish behavior.
- Add regression tests before behavior changes (RED/GREEN/REFACTOR).
- Preserve tenant authorization, RLS, quotas, rate limits, and SSRF controls.

### Phase 2 — Service workflows
- Deliver independently usable SEO, AEO, and GEO flows using the approved product boundaries.
- Reuse crawl/acquisition, brand/entity, citation, prompt-intelligence, and monitoring modules.
- Keep each service's input scope minimal and service-specific.
- Avoid new migrations unless repository evidence proves persistence is necessary and the existing schema cannot support the contract. Any migration requires full schema/migration/journal/snapshot review and database verification.

### Phase 3 — Frontend and reporting
- Upgrade the existing SEO, AEO, and GEO dashboard pages in place; do not add unapproved top-level navigation categories.
- Preserve the owner-approved dashboard navigation and the exact approved AEO tabs and SEO tabs. The user explicitly authorizes independent design of unspecified internal page layouts and interactions.
- Provide responsive, accessible, bilingual Persian/English interfaces, correct RTL/LTR behavior, and the repository's approved Persian font.
- Display real evidence, sample limitations, freshness, provider state, and explicit empty/unavailable states. Never display invented customer metrics.
- Add unified cross-service views only where metric semantics are compatible; preserve separate service execution and entitlement.

### Phase 4 — Verification and release candidate
- Run focused tests, full applicable test suites, lint, typecheck, and build using the repository's package scripts and Node/pnpm versions.
- Verify positive, negative, boundary, partial-failure, tenant-isolation, and provider-unavailable paths.
- Perform frontend visual verification in fa/en and light/dark modes, with screenshots, if the execution environment supports it.
- Conduct adversarial review of changed code and exact diff.
- Produce a draft PR only after a coherent, reviewable slice is verified. Never merge into main.

## 4. Scope boundaries and owner decisions

Authorized: engineering architecture, implementation design, technical prioritization, internal UX/layout design where not fixed by owner-approved requirements, tests, documentation, and branch-local code changes for SEO/AEO/GEO.

Not authorized by this plan:
- Changing the owner-approved overall OXENN MVP product scope or the nine-domain product architecture.
- Silently deciding legal terms, privacy/retention policy where owner approval is required, launch geography, pilot cohort, commercial prices, billing/renewal/refund/overage rules, SKU entitlements, or contractual provider terms.
- Deploying to production, changing secrets, connecting paid third-party accounts, incurring provider costs, or performing destructive external actions.
- Modifying main or unrelated repository areas, deleting existing capabilities, rewriting migration history, or merging the branch.
- Claiming market leadership, guaranteed rankings, guaranteed citations, or unsupported superiority.

Where an unresolved owner/commercial/legal/provider decision blocks a production behavior, implement only the safe provider-neutral or explicitly unavailable state and record the decision as a release blocker. Do not invent a default.

## 5. In-scope paths

Potentially in scope after direct inspection:
- src/features/ai-intelligence/**
- src/services/ai/**
- src/services/crawler/** and existing acquisition modules where directly required
- src/app/actions/** and src/app/api/v1/** routes directly owned by SEO/AEO/GEO
- src/app/[locale]/dashboard/{seo,aeo,geo}/**
- src/components/features/** components directly used by those pages
- Relevant tests under tests/**
- Relevant architecture/product docs under docs/**
- PLAN.md and docs/REPOSITORY_CONTEXT.md when the verified repository context materially changes

Do not change database schema, migrations, billing, global navigation, authentication, or shared dashboard shell unless a concrete blocker is proven and the smallest safe change is documented first.

## 6. Acceptance criteria

1. Existing independent SEO/AEO/GEO services remain independent and authenticated.
2. Customer-facing metrics are derived from actual observations or explicitly marked unavailable/partial; no synthetic fallback is represented as live evidence.
3. Provider failures, unsupported surfaces/locales, empty results, and insufficient samples remain distinguishable.
4. Every finding can be traced to scoped evidence and an analyzer/provider version.
5. Persian/English normalization is deterministic and covered by tests.
6. Tenant isolation, authorization, quotas, SSRF boundaries, and existing service contracts remain intact.
7. The three dashboard surfaces expose usable workflows and honest empty/error/loading/partial states in Persian and English.
8. No unapproved combined score or unsupported claim is shown.
9. Focused and full applicable verification is recorded honestly; unrun visual/runtime checks remain explicit blockers.
10. The final diff contains only authorized work on this branch; main remains unchanged.

## 7. Stop conditions

Stop the affected work and record a blocker if:
- A product, legal, privacy, provider-terms, commercial, or schema contradiction cannot be resolved from approved sources.
- A required provider cannot be used lawfully or safely.
- A change would weaken authentication, tenant isolation, SSRF, quotas, RLS, or evidence provenance.
- The required runtime, database, browser, or test environment is unavailable and the missing evidence is material.
- The GitHub branch or source baseline changes unexpectedly.

## 8. Verification and reporting

Use the repository's TDD workflow. Tests must be written first for behavior changes and must fail for the intended reason before implementation. Report exact files, commands, results, negative-path coverage, git refs, and unresolved limitations. Status is COMPLETE only when all applicable acceptance and verification criteria are demonstrated; otherwise report INCOMPLETE or BLOCKED.

## 9. Execution log — 2026-12-17

### Completed branch-local changes (source-reviewed; not runtime-verified)
- Created this branch from main at 8517bae5e5cd2a67ace3109a388b2204d64120c7. No main changes.
- AEO: removed automatic demo Page seeding and read-time analysis side effects; removed the hardcoded demo brand/content fallback; require acquired page-body evidence with a matching page URL and valid acquisition timestamp; moved the analyzer/scoring contract to v2; suppress legacy v1 analyses, alerts, FAQ opportunities, and KG alignments from customer views; added honest UI empty states and disabled execution until the acquisition workflow can supply evidence.
- GEO: removed implicit MockAIVisibilityProvider fallback; mock provider is explicit-only and forbidden in production; resolve the provider before creating audit rows; require at least four successful observations out of seven before publishing an aggregate score; keep the score UNKNOWN (null) for all-failed or insufficient samples; persist per-prompt provider/model/version/response-origin/timestamp/latency provenance; hide legacy v1 audits; load the latest persisted v2 audit; explicitly disclose Gemini-only coverage. URLs emitted in free-form model text are now unverified references, not citations; citation metrics remain UNKNOWN unless the provider supplies structured grounding metadata. Prompt Intelligence rejects inactive/unsupported models before persistence and routes the exact selected Gemini model to its adapter. Model IDs were migrated from legacy 1.5 entries to Gemini 3.8 Flash (stable) and Gemini 3.1 Pro (preview), based on Google's current model documentation.
- SEO: disabled the legacy technical endpoint that returned fixed scores and heuristic findings outside the canonical acquisition pipeline; it now returns an explicit 503 unavailable state with no score. Replaced the SEO root placeholder with a bilingual, evidence-aware service workspace.
- Frontend: replaced the AEO and GEO placeholders with service workspaces; AEO exposes the owner-approved seven tabs; GEO groups the five owner-defined capability areas and hosts the live-observation workflow; the legacy AEO audit URL redirects to GEO.
- Added Vitest coverage for AEO content evidence, read-only dashboard behavior, live provider selection, provider provenance, all-failed GEO samples, and the legacy SEO endpoint response.

### Remaining blockers and next work
- The canonical Page persistence model currently stores crawl metadata (title, meta description, content hash, word count), not the acquired page body. AEO therefore remains safely unavailable until a source-backed content acquisition/snapshot path is designed and implemented. No migration was added.
- GEO currently supports Google Gemini only, and only when an approved GOOGLE_AI_API_KEY is configured. ChatGPT and Perplexity are explicitly not claimed as supported.
- The SEO technical endpoint is fail-closed, not a completed crawler integration. The next engineering step is to connect it to the approved tenant-scoped acquisition pipeline and derive findings only from persisted observations.
- Existing AEO scoring heuristics (semantic coverage, question matching, citation readiness, structured-answer checks) need a full evidence/methodology redesign before v2 results can be enabled for customers. The new evidence gate prevents current production execution until that work is complete.
- GEO's current aggregate is an experimental, rule-based diagnostic index, not a calibrated probability or cross-engine visibility measure. It requires calibration against human-reviewed datasets and broader market/provider coverage before commercial claims.
- The Gemini adapter's model IDs are current, but the transport still uses the existing AI SDK generateText path. Google's current documentation identifies the Interactions API as the default direction and GenerateContent as legacy; migrate the transport after verifying supported SDK versions and updating the lockfile.
- Product/legal/provider decisions remain open where required by MVP-00; this branch does not set pricing, SKU rules, retention policy, launch market, or paid-provider terms.

### Verification status
- Source files and the final GitHub diff were inspected after edits.
- Vitest, typecheck, lint, application build, database/RLS verification, and browser visual checks have **not** been run. No GitHub Actions run or check-run was produced for this branch. The Vercel commit statuses report a deployment rate limit (retry in 24 hours); this is a platform quota failure, not a code-test result. Do not treat the added tests as passing.
- No database schema, migration, secrets, deployment, production data, main branch, or merge operation was changed.

