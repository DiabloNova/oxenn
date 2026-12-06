# ClaimTrace Technical RFC — Research and Architecture Preparation Report

**Date:** 2026-12-06  
**Repository:** DiabloNova/oxenn  
**Branch:** feat/claimtrace-technical-rfc  
**Baseline:** main at fceb1273926d34c7db1c93ea0480b1de664f09f9  
**RFC:** [OXENN_CLAIMTRACE_TECHNICAL_RFC.md](../../architecture/features/OXENN_CLAIMTRACE_TECHNICAL_RFC.md)  
**Status:** COMPLETE — DOCUMENTATION ONLY

## 1. Objective and authorization

Create a new branch directly from the current main branch and prepare the dedicated architecture document requested by the repository owner:

**Oxenn ClaimTrace — Technical RFC & Innovation Specification**

The authorized change was limited to architecture documentation and the mandatory task report. No source code, database schema, migration, API, UI, provider, configuration, dependency, or deployment behavior was authorized or changed.

## 2. Baseline

- Repository default branch: main.
- Verified main commit before branch creation: fceb1273926d34c7db1c93ea0480b1de664f09f9.
- Requested branch did not exist when checked.
- New branch was created from main, not from another feature branch.
- The RFC records this exact baseline commit in its metadata.
- Main remained at the same commit during the final verification.

The work was performed through the connected GitHub repository interface. A local checkout and local working-tree status were not available in this execution path; no claim about a local filesystem working tree is made.

## 3. Repository investigation

The following governance and architecture sources were inspected before preparing the RFC:

- AGENTS.md, including repository scope, evidence, data integrity, migration, reporting, and security rules.
- BLUEPRINT.md and SKILL.md for the controlled investigation, implementation, verification, and reporting lifecycle.
- SPEC.md for source-of-truth, evidence, and tenant-isolation invariants.
- README.md, package.json, docs/README.md, and docs/REPOSITORY_CONTEXT.md.
- The current product specification and product architecture.
- AI Prompt Intelligence, AI Visibility, AI Citation Intelligence, AI Processing Pipeline, Knowledge Graph, Crawl Acquisition, and Observability architecture documents.
- Brand Evidence Data Model follow-up.
- Canonical Drizzle schema and relevant AI-intelligence types, services, repositories, and provider code.

### 3.1 Verified repository observations

1. Prompt executions already preserve the resolved prompt, provider/model identifiers, response origin, response text, status, and timestamps. The response-origin contract distinguishes live, simulated, and unknown.
2. Citation sources and occurrences already preserve tenant scope, source URLs, execution relationships, excerpts/positions, and observation times.
3. Pages already have a content hash, but a hash alone is not an immutable, retrievable history of prior page content.
4. The current schema does not define the complete ClaimTrace model proposed in the RFC: claim identity/version, source snapshot version events, claim observations, typed evidence links, lineage hypotheses, or propagation measurements.
5. The canonical graph architecture already distinguishes extracted KG evidence from authoritative canonical Entities. Extracted relationships must not automatically become canonical truth.
6. The current citation-intelligence path requires a successful live execution before creating citation evidence. ClaimTrace preserves this evidence-origin boundary.
7. The repository still contains mock/synthetic paths in the AI-intelligence area, including a canned mock provider and synthesized sample AEO text. Such outputs cannot be treated as observations of external AI products.
8. The Brand Evidence follow-up documents gaps between Brand, Project, Website, Page, crawl results, and supporting-document provenance. ClaimTrace must not assume these relationships are already complete.
9. The current domain contract allows exactly one Website per Workspace, including when soft-deleted. The proposal does not add another Website per Workspace for testing or experimentation.
10. The existing PostgreSQL/Drizzle/pgvector architecture is sufficient as the initial persistence candidate. The RFC explicitly avoids requiring a graph database before a measured need exists.

These are repository observations from the inspected main-branch files; they are not claims that all related features are production-ready.

## 4. Prior-art and market investigation

The main research conclusion is that a broad “claim extraction + fact-checking + citations + source graph + correction recommendations” proposal would duplicate known work. The RFC was narrowed accordingly.

| Source | Finding relevant to ClaimTrace | Design consequence |
|---|---|---|
| ProVe, 2023 | Research on checking whether cited text supports knowledge-graph claims | Claim-to-source verification is established prior art |
| PQ-EID, 2026-10-25 | Evidence interaction and source-dependency analysis that accounts for provenance and alternative source groupings | Dependency-aware evidence aggregation is not claimed as new; lineage uncertainty must remain explicit |
| Peec AI product and changelog | Publicly describes facts-based AI answer fact-checking, Supported/Contradicted claims, source pages to correct, page-version history, actions, and time-based source/brand analysis | Generic AI fact-checking, source tracing, page versioning, and remediation are not a defensible novelty claim |
| OtterlyAI public product/changelog | Publicly describes AI answer monitoring and citation/source analytics | Generic prompt and citation monitoring is not differentiated |
| W3C PROV-O | Established vocabulary for entities, activities, agents, derivation, attribution, quotation, and revision | Reuse existing provenance concepts instead of inventing an incompatible base ontology |
| W3C Web Annotation | Stable text annotation model, quote/position selectors, Unicode code-point and logical text-order requirements | Use precise text anchoring, particularly for Persian and bidirectional text |
| WO2026128030A1 | Published PCT application concerning knowledge attribution and answer validation for generative AI output | Source-linked generated-answer validation is a relevant patent-landscape area |
| US20260203773A1 | Published application concerning candidate-assertion extraction, verification strategies, evidence sources, and evaluation | Generic automated assertion verification is a material patent-risk area requiring qualified review |
| US12511301B1 | Related public patent on structured documents with traceable source lineage | Adjacent source-lineage work must be considered in a broader landscape review |

The public patent records contain legal-status disclaimers. The report does not determine legal status, patent validity, enforceability, claim scope, ownership, or freedom to operate.

### 4.1 Resulting novelty hypothesis

The RFC does **not** claim that ClaimTrace or any component is globally new.

The candidate differentiator is narrowed to a repeatable, claim-level temporal propagation measurement:
- align immutable source-version events with repeated observations of live external AI answers;
- compare claim-state transitions across versioned provider/model/prompt cohorts and languages;
- report observed propagation intervals, stale-assertion persistence, cross-engine divergence, and censoring;
- preserve source-lineage uncertainty and alternative plausible dependency groupings;
- distinguish descriptive observations and associations from experimentally supported causal effects.

The reviewed sources establish substantial prior art and commercial overlap, but do not establish whether this exact combination is already implemented or claimed elsewhere. A broader search and professional claim-by-claim IP review remain mandatory before novelty or exclusivity claims.

## 5. RFC contents

The 0.1.0 RFC includes:

- product and repository context;
- prior-art and market comparison;
- a precise problem statement and narrowed innovation hypothesis;
- goals and non-goals;
- claim identity, version, observation, and epistemic-state vocabulary;
- source snapshot and version semantics;
- Persian/English claim normalization and alignment requirements;
- evidence-link and source-lineage relation vocabulary;
- live provider observation eligibility and comparability;
- temporal propagation interval and measurement definitions;
- controlled intervention and causal-language requirements;
- conceptual data model and tenant-isolation rules;
- conceptual API/event boundaries;
- security, privacy, SSRF, rights, and retention considerations;
- benchmark, adversarial test, and acceptance criteria;
- phased delivery and open decisions;
- research references and a final decision record.

The RFC explicitly marks ClaimTrace as **PROPOSED — NOT IMPLEMENTED — NOT YET PRODUCT-APPROVED**. It does not authorize implementation phases, database changes, migrations, UI, or deployment.

## 6. Files created or modified

### Created

- **docs/architecture/features/OXENN_CLAIMTRACE_TECHNICAL_RFC.md**
- **docs/tasks_reports/ai/claimtrace-technical-rfc-research-and-architecture-2026-12-06.md** (this report)

### Modified

- **docs/architecture/features/README.md** — added an index entry linking to the RFC and explicitly labelling it as a proposal, not an implemented capability.

### Not changed

No application source, tests, database schema, migration, migration journal, package manifest, lockfile, provider configuration, API, UI, or deployment file was changed.

## 7. Commit and branch record

The RFC was first committed, its Markdown code-span formatting was normalized in a subsequent documentation-only commit, and the feature architecture index was then updated.

- RFC initial commit: c2028dc8f56801816c78063ef6e45933f15f759f
- RFC formatting correction: 41b6176daaaf4ff162f7581e678dcef2a47e8778
- Feature index update: 6a11bbd268b9bbb029c09dbe028969225609a6a6

The formatting correction removed escaped backticks from Markdown code spans. The final RFC was fetched again from the branch and checked for those artifacts.

## 8. Verification

| Requirement | Result | Evidence |
|---|---|---|
| New branch created from main | HOLDS | GitHub branch reference and merge-base point to main commit fceb1273926d34c7db1c93ea0480b1de664f09f9 |
| Branch did not start from another feature branch | HOLDS | Branch was created with base ref main |
| RFC file exists on branch | HOLDS | Re-fetched exact repository path; final blob SHA c943de9f3ad80825282a08c40974461b1c00145d |
| RFC structure is present | HOLDS | Re-fetched file contains prior-art, temporal propagation, intervention, security, evaluation, and differentiation sections |
| Markdown code-span artifacts removed | HOLDS | Final fetched file contains zero escaped-backtick sequences |
| Feature index links to RFC | HOLDS | Re-fetched index contains the exact relative RFC link |
| Branch diff is limited to intended docs | HOLDS | GitHub compare against main shows only the RFC and feature README before this report commit |
| Runtime/build/typecheck/tests | SKIPPED | Documentation-only change; no code or runtime behavior was changed, and CI was not run |
| Markdown renderer/linter | SKIPPED | No local repository checkout or Markdown lint command was executed in this remote GitHub editing path |

A post-report GitHub compare was performed after this report was committed. It confirms the branch is based directly on the recorded main SHA and contains exactly the RFC, the feature architecture index update, and this task report. A GitHub compare is the remote diff/status evidence; no claim is made about a local Git working tree.

## 9. Remaining limitations and required decisions

- **Novelty is not proven.** The market and patent search was targeted, not exhaustive.
- **Freedom to operate is not determined.** Qualified patent counsel must review the relevant published claims and jurisdictions before implementation or commercial claims.
- **Product approval is pending.** The owner must decide whether this feature belongs in the approved product/service scope and which entitlement should govern it.
- **Live provider coverage is unverified.** Each adapter and allowed provider surface must be verified before an observation is labelled live.
- **Source rights and retention are unresolved.** Full-page snapshots cannot be retained by default; rights and privacy policy must be defined per source class.
- **Causal validity is unproven.** Controlled experiments and replication must establish whether source changes can be linked to answer transitions beyond descriptive temporal association.
- **Schema work is not authorized by this task.** Any future schema work must be separately planned and follow the repository's Drizzle-only migration rules.

## 10. Final status

**STATUS: COMPLETE — DOCUMENTATION ONLY**

The requested branch and architecture RFC have been created, the feature architecture index has been updated, and the mandatory research/implementation report has been added. No runtime or database behavior has changed.

**Next action:** none. Await explicit authorization before beginning the prior-art claim chart, prototype, schema design, or implementation phases.
