> **Owner decision correction — 2026-11-30:** OXENN has no Project domain entity. The current canonical model is User membership → Workspace → exactly one Website → Pages. All earlier uses of “Project-scoped” in this review are superseded by “Website-scoped”; “DB test project” refers only to the Vitest test project and is unrelated. The current main baseline is `a6b2a5f7fb23a03e66bfb894d956b9650b9f7bee`. This addendum does not authorize a migration or operational database change.

# TASK-106 Stage 3 — Design-Only Review Addendum

**Date:** 2026-11-29  
**Repository baseline:** `main` at `d55cdf453d98f38aacf041fd1de72f6fe04ec3b1`  
**Working branch:** `feat/task-106-stage-3-closeout-2026-11-29`  
**Related plan:** `docs/tasks_reports/database/task-106-stage-3-closeout-plan.md`  
**Authorization boundary:** review and design only. No migration authoring, migration generation, database connection, database inspection, backfill, test execution, deployment, or merge was performed.

## 1. Decision recorded

Continue TASK-106 through source-level review and implementation design only. Keep the existing working branch. Do not run `db:generate`, `db:migrate`, `db:push`, `test:isolation`, or any command that connects to a database until a separate non-production execution plan and explicit approval exist.

The next implementation is **not** to immediately add OperationRun tables. First finish the evidence and design gates below, with Website/Page relational ownership as the first database design item.

## 2. Source-level evidence checked

The following current-main files were read directly:

| File | Evidence / relevance |
|---|---|
| `database/schema/index.ts` | Canonical Drizzle declarations for `websites` and `pages`; current keys and FK definitions |
| `database/drizzle/meta/_journal.json` | Migration journal ends at index 19, tag `0019_kg_relationship_tenant_integrity` |
| `database/drizzle/meta/0019_snapshot.json` | Current generated snapshot records single-column Page→Website FK and no composite Website/Page ownership keys |
| `database/drizzle/0015_db_001_composite_tenant_fks.sql` | Existing precedent for read-only preflight, unique owner keys, composite FKs and removal of superseded single-column junction FKs |
| `database/drizzle/0017_entity_brand_associations.sql` | Existing composite-FK and preflight conventions for Entity/Brand association integrity |
| `database/drizzle/0018_kg_entity_canonical_resolution.sql` | KG canonical-resolution FK pattern |
| `database/drizzle/0019_kg_relationship_tenant_integrity.sql` | KG endpoint composite-FK pattern |
| `drizzle.config.ts` | Schema-only Drizzle config; output path is `database/drizzle` |
| `package.json` | Available scripts and Drizzle package versions |
| `src/core/database/migrator.ts` | Migration runner behavior and extension creation |
| `scripts/database/verify-tenant-tables.ts` | Generated tenant inventory derives from latest snapshot and ownership registry |
| `scripts/database/table-ownership-registry.ts` | Explicit ownership classifications for `pages` and `websites` |
| `src/core/database/tenant-tables.generated.ts` | Both `pages` and `websites` are already in the generated tenant table list |
| `tests/isolation/suite.ts` | Existing PostgreSQL/RLS isolation harness and its destructive setup behavior |
| `vitest.config.ts` | DB project currently has `passWithNoTests: true`; an empty DB test project can otherwise appear successful |
| `docs/tasks_reports/database/website-page-repository-alignment.md` | Documents application-level ownership checks and the remaining direct-SQL integrity gap |
| `docs/architecture/features/OPTIMIZATION_SCOPE_CONTRACT.md` | Defines scope contract and explicitly says persistence/runtime enforcement is not implemented |
| `docs/architecture/features/OPERATION_SCOPE_MAPPING.md` | Operation inventory, schema/repository drift and safe implementation order |

This is a targeted source/design review. It is not a claim that the complete application has been built, that all source files have been exhaustively reviewed, or that the live database matches the committed snapshot.

## 3. Confirmed Website/Page relational design gap

The current generated `0019_snapshot.json` describes:

- `websites.id`: primary key.
- `websites.organization_id`: tenant owner; Website has no unique key on `(id, organization_id)`.
- `pages.id`: primary key.
- `pages.organization_id`: tenant owner.
- `pages.website_id`: single-column FK to `websites.id`, `ON DELETE CASCADE`.
- `pages(id, organization_id)`: existing unique index `idx_pages_id_organization_id_fk`.
- No Page unique key on `(id, organization_id, website_id)`.
- No FK proving that the Page and its referenced Website have the same `organization_id`.

The existing PageRepository alignment document confirms that its queries check the Website under the same Workspace. This is useful application validation but does not make the relationship database-authoritative for direct SQL writers.

### Proposed logical constraint shape (design only; not DDL)

1. Make `websites(id, organization_id)` a valid composite FK target with a non-partial unique key.
2. Make `pages(id, organization_id, website_id)` a valid composite FK target with a non-partial unique key.
3. Replace the inline single-column Page→Website reference with a composite FK:
   `pages(website_id, organization_id) → websites(id, organization_id)`.
4. Preserve the existing `pages(id, organization_id)` unique key because existing junction tables refer to that pair.
5. Preserve the current delete behavior (`ON DELETE CASCADE`) and update behavior (`ON UPDATE NO ACTION`) unless a separate lifecycle review proves otherwise. Do not introduce new cascades from future historical OperationRun records to Website/Page.
6. Do not change the existing RLS policies as part of this relational constraint. RLS and FK integrity are different controls.

The composite key proves same-Workspace ownership. It does **not** by itself prohibit moving a Page between two Websites in the same Workspace. The current repository alignment says URL upsert must not move a normalized URL to another Website. Whether same-Workspace re-parenting is prohibited at the database layer is a separate domain decision and must not be accidentally claimed as guaranteed by the composite FK.

## 4. Migration design review checklist

Before any migration is authored, answer and record all of the following:

### 4.1 Data preflight

The read-only preflight must independently detect:

- Page rows whose `website_id` has no matching Website (anti-join / missing parent).
- Page rows where `pages.organization_id <> websites.organization_id`.
- Any unexpected nullability or duplicate-key condition that would prevent creation of the referenced unique keys.

The current single-column FK should make missing Website rows impossible under normal enforcement, but the anti-join is retained as a defensive assertion. The preflight must report counts and bounded samples, exit/fail on any violation, and never repair, reassign, delete, or rewrite rows.

### 4.2 Constraint transition

- Determine all existing inbound references to `pages(id, organization_id)` before considering any key removal; keep this key unless a complete dependency audit proves it is unused.
- Add/validate the new composite target keys and composite Page→Website FK before dropping the old single-column FK.
- Use stable, explicit constraint/index names.
- Confirm whether the Drizzle generator emits the expected composite FK and indexes for the pinned `drizzle-kit` version (`^0.31.11`) and the actual schema style in this repository.
- Ensure the generated snapshot, journal and migration agree. Never hand-edit a generated snapshot as a substitute for running the supported generator in a safe local checkout.

### 4.3 Operational risk

The checked-in migrator creates the `vector` extension before invoking Drizzle migrations. The migration path is therefore not just a pure SQL file replay. Before any rehearsal, inspect the exact environment checks and privileges expected by the runner.

The migration design must also establish:
- whether the pinned Drizzle runner wraps each migration in a transaction;
- whether the chosen unique-index creation strategy is compatible with that transaction behavior;
- expected lock duration and table-size impact;
- rollback/recovery plan if a constraint validation fails;
- whether the constraint can be installed in a low-risk staged sequence.

Do not choose `CREATE INDEX CONCURRENTLY` or a blocking index build by assumption. The choice depends on actual runner transaction behavior and deployment constraints.

## 5. Test harness safety findings

Two repository test-runner details need explicit handling before tests are authorized:

1. `tests/isolation/suite.ts` hardcodes a local PostgreSQL administrative connection and the database name `isolation_test_db`. Its setup drops that database with `DROP DATABASE ... WITH (FORCE)` when it already exists, recreates it, bootstraps it and runs all migrations. This is destructive to any database at that hardcoded name. Do not invoke it against an environment that might contain user data.
2. `vitest.config.ts` sets the DB project to `passWithNoTests: true` (with a temporary comment). Thus `pnpm test:db` can succeed without executing any database tests. A new DB acceptance test must be explicitly discovered and the run must prove a non-zero test count.

### Required harness design before test execution

- Prefer a dedicated test-only connection setting over hardcoded credentials.
- Require an explicit disposable-database marker/name and reject known production/staging connection patterns.
- Fail closed if the target database is not the intended disposable database.
- Ensure cleanup only touches resources created by that test run.
- Log the selected database identity without logging credentials.
- For migration rehearsal, create a fresh disposable database and prove the target identity before applying schema.
- Do not run the current isolation script until its destructive target is unambiguously isolated.

No harness changes were made in this design-only step.

## 6. PostgreSQL acceptance matrix for the future Website/Page migration

These are required tests after the migration is separately approved and implemented. They were not executed in this review.

| Case | Setup / operation | Expected database result |
|---|---|---|
| P1 valid relationship | Workspace A, Website A and Page A all use Workspace A | Insert succeeds |
| P2 cross-Workspace insert | Page row uses Workspace B while referencing Website A from Workspace A | Rejected by composite FK |
| P3 cross-Workspace update | Existing Page owner or Website reference is updated to a mismatched pair | Rejected by composite FK |
| P4 missing Website | Page references a nonexistent Website | Rejected by FK |
| P5 direct SQL bypass | Execute P2/P3 as SQL without using any repository method | Still rejected |
| P6 existing dependent key | Insert valid `pages_keywords`, `pages_topics`, and `pages_entities` references using `(page_id, organization_id)` | Existing composite junction FKs continue to work |
| P7 delete semantics | Hard-delete a Website in a disposable fixture with child Pages | Existing cascade behavior is preserved and explicitly asserted |
| P8 RLS independence | Run existing tenant-isolation assertions after migration | RLS tests still pass; FK tests do not substitute for RLS tests |
| P9 preflight fail-closed | Inject an invalid row in a pre-migration fixture with constraints safely disabled only in the disposable setup, then run the read-only preflight | Preflight fails and changes zero rows |
| P10 metadata consistency | Compare Drizzle source, generated SQL, latest snapshot and journal | All describe the same keys/FKs |

For P2/P3, assert the actual PostgreSQL SQLSTATE and constraint name, not merely that an application call returned an error. Do not infer same-Workspace Website re-parenting restrictions from this matrix; that is a separate policy.

## 7. OperationRun and scope: decisions still required before schema design

The current contract is directionally sound but not yet a persistence-ready schema. The following questions must be resolved before Gate E:

1. **Operation registry ownership:** enumerate only operations with verified execution paths. Brand-only prompt/visibility/Entity operations stay out of the Website-scoped registry.
2. **Monitoring semantics:** determine whether `monitoring_configs.targetUrl` identifies the managed Website, an external competitor target, or both. A recurring config is not itself a run; each actual check needs a unique invocation identity.
3. **Scope immutability:** define exactly when a run becomes accepted/immutable (transaction commit, queue publish, or a persisted accepted state). Queue failure and outbox/retry behavior must not create ambiguous acceptance.
4. **Whole-website manifest:** specify when the Page inventory is resolved, how newly discovered Pages are represented, and how the actual processed target set is reproducible.
5. **Selected-page cardinality:** determine whether cardinality is enforced by the transactional application service only or by a deferred database constraint trigger as well. If direct SQL writers are in threat scope, an application-only check is insufficient.
6. **Status authority:** define the shared run lifecycle without allowing it to drift from Crawl Job or other child state machines. Document the mapping for partial, cancelled, retried and terminal states.
7. **Idempotency:** define the unique idempotency scope (tenant + client key? operation type? request fingerprint?), retention window and behavior when the same key is reused with different scope/options.
8. **History retention:** soft-deleting Website/Page must not cascade-delete run history or result provenance. Define hard-delete/redaction behavior separately.
9. **First vertical:** website discovery/Crawl Job is the only proposed first integration. Do not migrate AEO, audits, monitoring and reports simultaneously.

### Scope validator test cases

- Valid whole-website scope; reject caller-supplied Page IDs in this mode.
- Valid single-page scope with exactly one Page.
- Reject empty selected set, duplicate IDs and malformed IDs.
- Normalize order deterministically; same set in a different order yields same fingerprint.
- Reject deleted, nonexistent, foreign-Workspace and foreign-Website targets without leaking whether foreign records exist.
- Reject unknown operation types and unsupported scope kinds before enqueue/persistence.
- Verify server tenant context overrides/rejects any caller-supplied organization identifier.
- Verify a retry retains run ID and immutable scope; explicit rerun creates a new run.
- Verify selected target manifest and whole-site resolution snapshot are attributable to the run.

## 8. Canonical schema/repository reconciliation inventory

Before adding OperationRun FKs to existing result tables, each family needs a canonical source-of-truth decision and round-trip persistence test:

| Family from `OPERATION_SCOPE_MAPPING.md` | Reconciliation requirement |
|---|---|
| AEO analysis and child outputs | Align `aeo_analyses`, `faq_opportunities`, `kg_alignments` columns, tenant owner, Page/Analysis relation and repository SQL |
| Diagnostic Findings | Align canonical `diagnostic_findings` columns with the fields written/read by site-architecture services |
| AI Visibility Audit and Audit Prompt | Align Brand ownership, audit identity, prompt child lifecycle, result columns and fallback-to-memory behavior |
| Premium Audit | Align canonical report payload/lifecycle fields with route and repository writes |
| Crawl Job | Confirm canonical tenant column and the stable parent/child relationship before attaching the first Website-scoped OperationRun |
| Monitoring | Resolve target and recurring schedule/check identity before any run FK |

For each family, acceptance requires:
- one canonical schema and repository contract;
- successful write followed by a read of the persisted record;
- explicit failure when persistence fails (no success-shaped in-memory fallback);
- positive and negative ownership tests;
- migration compatibility review before any DDL;
- a separate narrow PR or task if it is independently shippable.

Do not force all these reconciliations into one large migration.

## 9. Dependency-ordered closeout and measurable gates

| Gate | Must be true before proceeding | Measurable acceptance |
|---|---|---|
| A — Contract freeze | Current Workspace/Website/Brand/Scope boundaries reviewed | 100% of operation candidates classified; every Website-scoped candidate has allowed scope and readiness status |
| B — Website/Page integrity design | Current schema, snapshot, journal, migration chain and lifecycle reviewed | Written constraint map; all P1–P10 tests specified; preflight is read-only and fail-closed; no unresolved cascade decision |
| C — Persistence drift inventory | AEO, findings, visibility, premium, crawl and monitoring paths traced | Each family has exact schema/repository/route/test file list and a canonical contract decision or explicit follow-up |
| D — Scope domain design | Operation registry and Scope semantics agreed | Every supported operation has an allowed-scope set; all validator test cases above are specified; fingerprint inputs fixed |
| E — OperationRun persistence design | Gates B–D accepted | ERD/cardinality, unique keys/FKs, idempotency, status mapping, history policy and first vertical are all documented |
| F — Closeout evidence | Required work implemented in later authorized steps | All changed-area typecheck/lint/unit checks pass; DB tests run with non-zero test count on disposable PostgreSQL; positive/negative DB constraints proven; generated metadata consistent; no live DB mutation |

A gate is not complete because a document exists. Each gate must have the listed evidence and a reviewer decision.

## 10. Exact no-change boundary for this review

- No schema or migration SQL was authored or generated.
- No snapshot, journal or generated tenant inventory was edited.
- No code, repository, route, test or configuration file was changed.
- No database URL was read from the environment or used to connect.
- No migration, test, build or lint command was run.
- No production/staging/Workspace/Platform Admin data was accessed.
- No Stele task status was changed.
- The only intended repository change from this review is this design addendum on the existing working branch.

**Conclusion:** TASK-106 remains open. The next safe work product is a reviewed, source-backed implementation specification for Gate B and the Gate C/D file-level reconciliation—not a migration. After those designs are reviewed, implementation can be separately authorized and rehearsed in a disposable PostgreSQL environment.


## Owner decision correction — verified repository gaps (2026-11-30)

The current main baseline confirms three independent Stage 3 blockers: (1) the partial unique index on websites(organization_id, domain) for active rows does not enforce one Website per Workspace; (2) createWorkspaceAction(name) creates an Organization and membership without a Website; and (3) pages.website_id references websites.id without a composite foreign key proving organization_id equality. The current schema also stores Brand and Website under organization_id without a direct Brand→Website foreign key. These are repository/schema facts, not claims about the live database. Stage 3 remains unaccepted until the contracts and disposable-PostgreSQL evidence close these gaps. No live database change is authorized.
