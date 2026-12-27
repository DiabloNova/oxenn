# Oxenn Productization — WS0 Initial Baseline Snapshot

**Status:** Initial evidence snapshot — WS0 is in progress; this is not the WS0 exit-gate report.  
**As of:** 2026-12-17  
**Governing authority:** Stele `DOC-262` — *Oxenn Productization Master Plan — Iran-First, Evidence-to-Outcome v1.0*  
**Tracking task:** Stele `TASK-263`  
**Repository:** `DiabloNova/oxenn`

## 1. Purpose and evidence standard

This snapshot records the first live-repository and project-graph observations made while starting WS0. It separates current observations from historical documents, prior agent reports, hypotheses, and unknown runtime state.

It does not declare the product launch-ready, certify any capability, authorize continuation of superseded work, or replace the final owner-reviewed WS0 baseline and conflict register.

## 2. Isolated execution branch

A dedicated branch was created for WS0:

- Branch: `productization/phase-1-ws0-baseline-2026-12-17`
- Base branch: `main`
- Exact starting commit: `8517bae5e5cd2a67ace3109a388b2204d64120c7`
- The GitHub ref was read back immediately after creation and matched the starting SHA of `main`.

The only repository change authorized in this initial pass is this WS0 documentation artifact on the dedicated branch. Do not modify `main`, existing branches or PRs, production, databases, migrations, payment/provider activation, or deployments.

## 3. Governing product and strategy sources

The following are retained as distinct authorities:

| Source | Governing meaning |
|---|---|
| Stele `DOC-262` | Sole productization execution plan and ordered workstreams. |
| Stele `KNOW-66` | Owner-approved MVP: businesses selling physical products, digital products, services, and social-commerce offers; existing offers only; Oxenn assesses, plans, tracks, and manages work but does not independently perform external actions. |
| Stele `DOC-18` | Strategic product model: Digital Product Assessment and Product Value & Competitiveness Assessment, connected by shared planning, approval, and outcome measurement. |
| Stele `DOC-243` / `DOC-220` | Integrated platform, independently selectable SEO/AEO/GEO services with optional bundles, Iran-first validation, then staged expansion. |
| `docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md` | Repository product specification, effective 2026-11-12; it explicitly distinguishes approved product scope from implementation/release status. |
| `docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md` | Approved working target architecture; it is not proof that the target capabilities are implemented. |

DOC-262 remains the only execution authority. The other sources preserve product intent and constraints; they do not independently authorize implementation.

## 4. Repository documentation freshness

The current `main` head observed during this pass is `8517bae5e5cd2a67ace3109a388b2204d64120c7` (commit dated 2026-12-14).

Several repository baseline documents are materially older than that head:

| File | Snapshot stated inside the document | Initial disposition |
|---|---|---|
| `docs/REPOSITORY_CONTEXT.md` | 2026-11-02; baseline `1517034c5820fb2215567ad3dff2bf04da30c800` | Historical orientation; current structure and claims require revalidation. |
| `docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md` | Revision 2026-11-07; repository baseline `7bd2b6ba04e18abbcaf772fac63f29c465a45a42` | Target architecture input; not current implementation evidence. |
| `docs/project/MVP_ENGINEERING_BASELINE.md` | Prepared 2026-11-12; refers to older main/code inspection baselines | Historical engineering assessment; not a current repository-wide audit. |
| `docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md` | Effective 2026-11-12 | Product-scope authority; not implementation evidence. |

The repository root contains `AGENTS.md`, `BLUEPRINT.md`, `SPEC.md`, and `SKILL.md`. These were read before this work. Their common control model requires live inspection, evidence-backed claims, exact scope, preservation of existing state, and explicit reporting of unknowns. DOC-262 governs productization sequencing; repository safety controls remain applicable.

## 5. Pull-request and branch inventory — initial pass

GitHub returned **75 branches** and **7 open pull requests** at the time of inspection. The open PRs were:

| PR | Title | Head branch | Base branch |
|---|---|---|---|
| #218 | fix(database): enforce immutable website identity | `fix/website-identity-immutability-2026-12-16` | `fix/task-160-aeo-persistence-2026-12-12` |
| #217 | Dependency update: `@xyflow/react` | Dependabot branch | `main` |
| #216 | Dependency update: `@types/node` | Dependabot branch | `main` |
| #215 | Dependency update: `jsdom` | Dependabot branch | `main` |
| #214 | Production dependency updates | Dependabot branch | `main` |
| #213 | AEO persistence / former TASK-160 work | `fix/task-160-aeo-persistence-2026-12-12` | `main` |
| #208 | Remediation event recorder workflow | `chore/repository-change-control-pr-workflow-2026-12-10` | `main` |

### PR #213 and PR #218 — governance/dependency risk

- PR #213 is open, has 29 changed files, and its head is `967e5f4da5f77dac3b6cf514777dd3d15decb358`.
- Comparing the current `main` with the PR #213 head reports 52 commits ahead and 19 behind; the comparison reports a diverged history.
- PR #218 is open, has 7 changed files, and its head is `0c368ebdb1567a2fb0a93f97d7b7a55f1bf376e9`.
- PR #218 is based on PR #213's branch. Its description explicitly says it depends on PR #213 because it uses migrations 0025–0027.
- Comparing current `main` with PR #218's head reports 55 commits ahead and 19 behind; the comparison reports a diverged history.
- DOC-262 explicitly says former TASK-160 work is superseded and is not authorization to continue. The PRs and branches remain repository state and historical evidence; this snapshot does not close, retarget, merge, rebase, or otherwise modify them.

This is a sequencing and governance risk, not a finding that either PR's implementation is defective. Both PRs require revalidation and explicit mapping to DOC-262 before any continuation or merge decision.

## 6. Current main checks and workflow observations

For `main@8517bae5e5cd2a67ace3109a388b2204d64120c7`:

- The combined GitHub commit status reported four contexts: three Vercel contexts in `failure` and one Vercel context in `success`. These statuses do not, by themselves, establish whether the failures are application defects, preview/deployment limits, or unrelated deployment conditions.
- The filtered Actions inventory for this exact head SHA returned 104 workflow runs: 97 successful Remediation Event Recorder runs, one failed Production Database Migrations run, and two successful Dependabot update runs. No CI workflow run appeared in that returned set.
- The Production Database Migrations run observed in the returned set was run `49732715692`, dated 2026-12-16, with conclusion `failure`.

The causes and operational implications of these deployment/workflow states remain **NOT VERIFIED**. Do not infer production database mutation, a successful migration, or a code/build failure from these status summaries. Inspect the relevant run details and logs before making those claims.

## 7. Stele task-state observations

The current Stele task listing returned 93 task/objective/epic records:

- 6 `in_progress` (including the new `TASK-263`)
- 17 `open`
- 66 `done`
- 4 `cancelled`

DOC-262 explicitly states that former DOC-99 tasks `TASK-106`, `TASK-108`, and `TASK-160` are not authorization to continue. It also states that `TASK-143` and `TASK-229` do not independently define productization priorities. Their current lifecycle statuses are preserved and must be reconciled administratively; this work does not cancel, archive, complete, or resume them.

Other open and in-progress records still require mapping to a DOC-262 workstream or an explicit hold decision. A task's `open` or `in_progress` status is not proof that its work is current, authorized, or complete.

## 8. Unresolved owner decisions recorded in DOC-262

The following decisions must not be silently made by implementation:

1. Beachhead customer segment.
2. Website requirement by onboarding/product path, including the conflict between single-Website-per-Workspace and social-commerce sellers.
3. Workspace, Brand, Website, Social Profile, Marketplace Store, Offer, seller, and sales-channel relationships.
4. First sellable customer journey and included evidence sources.
5. Minimum required and optional Product Intelligence Profile attributes by offer type.
6. Service packaging, pricing, limits, billing, refunds, and support boundaries.
7. Provider strategy by capability, geography, data sensitivity, quality, cost, and terms.
8. Data permissions, consent, retention, deletion, residency, and provider egress.
9. Assessment quality, confidence calibration, benchmark methodology, and evidence thresholds.
10. Execution autonomy and the actions requiring customer approval.
11. Pilot cohort, success metrics, pricing, duration, and data-sharing agreement.
12. First international expansion market and its validation requirements.

These decisions require options, evidence, trade-offs, owner choice, and consequences.

## 9. Starting hypotheses — not confirmed defects

DOC-262 carries forward these audit inputs for fresh validation: synthetic AEO sample data, simulated AI-visibility provider fallback, random scoring in legacy technical SEO paths, free-audit authorization, earlier CI failures, Vercel rate-limit/deployment messages, and the Website/social-commerce domain conflict.

These remain hypotheses or historical observations until checked against current code, current workflow evidence, and—where authorized—runtime behavior. No customer impact, production corruption, or current defect is asserted by this snapshot.

## 10. Explicit limits of this snapshot

- This is an initial WS0 evidence snapshot, not a complete repository audit or the WS0 exit-gate report.
- Production runtime, production databases, secrets, provider accounts, and live customer data were not accessed.
- No migration, deployment, payment, provider activation, PR mutation, branch mutation outside creating this branch, or product-code change was performed.
- Existing tasks, branches, PRs, and historical documents were preserved.
- All unverified states remain labeled as such.

## 11. Next WS0 work

1. Complete the source-of-truth register across product decisions, architecture, repository baselines, market evidence, security constraints, and commercial assumptions.
2. Inventory all current branches, PRs, CI checks, deployments, provider integrations, database boundaries, documentation, and mock/live paths with evidence and a disposition.
3. Reconcile all active Stele tasks against DOC-262 without silently resuming or cancelling historical work.
4. Revalidate the documented architecture and engineering baseline against the live repository.
5. Produce the owner-reviewable baseline and conflict register, then stop at the WS0 exit gate for review.

**WS0 status: IN PROGRESS — initial branch and evidence snapshot established; exit gate not yet met.**
