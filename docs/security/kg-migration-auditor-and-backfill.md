# Workspace Knowledge Graph Migration Auditor and Backfill

## Purpose

Workspace Knowledge Graph migrations must not use an unscoped `UPDATE` under forced Row Level Security (RLS). The ordinary Workspace migrator remains subject to tenant RLS. A separate, read-only auditor checks global integrity, while the Backfill uses the ordinary migrator one tenant at a time.

The tool is `pnpm db:kg-integrity`:

- `pnpm db:kg-integrity audit` performs a read-only global audit.
- `pnpm db:kg-integrity backfill` performs a read-only Backfill dry-run.
- `pnpm db:kg-integrity backfill --apply --confirm-database oxenn_workspace` applies the idempotent, tenant-scoped Backfill.

The tool never prints connection URLs, passwords, tenant identifiers, entity names, or entity payloads.

## PostgreSQL role separation

The Workspace database requires two independent credentials:

| Role | RLS behavior | Required permissions | Purpose |
| --- | --- | --- | --- |
| `oxenn_workspace_auditor` | `BYPASSRLS` | Column-level `SELECT` only on approved columns in `entities`, `entity_relationships`, `kg_entities`, and `kg_relationships` | Read-only global integrity audit |
| `oxenn_workspace_migrator` | No `BYPASSRLS` | Existing migration privileges, including tenant-scoped `SELECT` and `UPDATE` on the graph tables | Controlled tenant-by-tenant Backfill |

Never grant `BYPASSRLS` to `oxenn_workspace_migrator`, `app_runtime`, or another runtime role. The auditor is a separate login and must not be a member of another PostgreSQL role. It must not be a table owner, database owner, superuser, role administrator, or database creator.

The auditor must have no table-wide `SELECT` privilege. Grant only the following columns:

- `public.entities`: `id`, `organization_id`, `name`, `entity_type`, `deleted_at`.
- `public.entity_relationships`: `id`, `organization_id`, `source_entity_id`, `target_entity_id`, `relationship_type`, `deleted_at`.
- `public.kg_entities`: `id`, `tenant_id`, `name`, `type`. After migration 0018, additionally grant `canonical_entity_id`, `resolution_status`, `resolution_method`, and `resolved_at`.
- `public.kg_relationships`: `id`, `tenant_id`, `source_entity_id`, `target_entity_id`.

Do not grant access to `properties`, `source_chunk_ids`, document content, credentials, or unrelated tables. The verification script fails closed if any additional application-table column is readable, if the auditor has any write privilege, or if it can execute an application `SECURITY DEFINER` function.

## Provisioning the auditor

Provision the role separately on the intended `oxenn_workspace` database using the approved database-owner procedure. Do not put a password in SQL, source control, a migration, a workflow file, shell history, or chat. Set the credential through the approved Neon/secret-management interface and store the resulting connection URL only in the GitHub Environment secret `OXENN_WORKSPACE_AUDIT_DATABASE_URL`. Configure a distinct environment-scoped URL in both `database-migration-rehearsal` and `production-database-migrations`; never reuse the Production connection string in the rehearsal environment.

For a database where the role does not exist, the database owner can use the following as a provisioning checklist. It deliberately omits a password; set the login credential only through the approved Neon/secret-management interface. Do not run this as part of application migrations:

```sql
CREATE ROLE oxenn_workspace_auditor
  LOGIN BYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOREPLICATION NOINHERIT;

ALTER ROLE oxenn_workspace_auditor
  SET default_transaction_read_only = on;

ALTER ROLE oxenn_workspace_auditor
  SET row_security = on;

GRANT CONNECT ON DATABASE oxenn_workspace TO oxenn_workspace_auditor;
GRANT USAGE ON SCHEMA public TO oxenn_workspace_auditor;

GRANT SELECT (id, organization_id, name, entity_type, deleted_at)
  ON TABLE public.entities TO oxenn_workspace_auditor;

GRANT SELECT (id, organization_id, source_entity_id, target_entity_id, relationship_type, deleted_at)
  ON TABLE public.entity_relationships TO oxenn_workspace_auditor;

GRANT SELECT (id, tenant_id, name, type)
  ON TABLE public.kg_entities TO oxenn_workspace_auditor;

GRANT SELECT (id, tenant_id, source_entity_id, target_entity_id)
  ON TABLE public.kg_relationships TO oxenn_workspace_auditor;
```

After migration 0018 has added the resolution columns, grant only those four additional columns on `kg_entities`:

```sql
GRANT SELECT (canonical_entity_id, resolution_status, resolution_method, resolved_at)
  ON TABLE public.kg_entities TO oxenn_workspace_auditor;
```

The migration workflow performs the global audit of both EntityRelationships (migration 0017) and Knowledge Graph relationships (migration 0019) before it runs Workspace migrations. Migration 0018 cannot grant access to columns that do not yet exist. Therefore, after migrations 0018 and 0019 have been applied (migration 0017 is already present on `main`), the database owner must apply the four-column grant above and verify the auditor's grants before running a new read-only Backfill dry-run and then the separate Backfill workflow. The Backfill workflow is deliberately separate from schema migration so a partially provisioned auditor cannot leave schema changes applied while silently skipping data.

After the DBA has applied the four new canonical-resolution column grants, dispatch **Workspace KG Canonical Backfill** from `main` with `operation=dry-run` and the matching protected target environment. This mode uses only the read-only auditor credential, reports aggregate unique/no-match/multiple-match classifications, and performs no database writes. Review the workflow summary and ensure the auditor can read the four new canonical-resolution columns.

Only after the dry-run is reviewed and the rehearsal migration/Backfill sequence has passed, dispatch the same workflow again with `operation=apply`, `confirm_preflight_reviewed=true`, and `confirm_backfill=true`. For `database_target=production`, also require `confirm_production=true` and the protected `production-database-migrations` environment approval. The workflow accepts only the `main` ref and connects only to `oxenn_workspace`; it never touches Platform Admin. Do not dispatch either mode until migration 0017 remains recorded in the migration ledger, migrations 0018 and 0019 are applied, and the auditor's post-0018 column grant is verified.

This checklist is not a self-service grant script. If the role already exists, stop and inspect its role memberships, database grants, table grants, column grants, ownership, and role configuration before changing it. Do not assume that applying the GRANT statements removes older privileges.

The auditor URL and migrator URL must target the same direct PostgreSQL host, port, and `oxenn_workspace` database. The tool rejects Neon pooler endpoints, role/database mismatches, TLS downgrade, destination overrides, and extra URL options. The migrator URL is read from `OXENN_WORKSPACE_MIGRATION_DATABASE_URL`; it is never substituted with a runtime URL.

## AEO persistence migration preflight

The AEO persistence migrations add a unique FAQ natural key and tenant-composite foreign keys. Before applying them, the protected Workspace migration workflows run `pnpm db:aeo-persistence-preflight` using a separate, read-only cross-tenant auditor. This check is intentionally separate from both the four-table Knowledge Graph auditor and the Website-domain auditor; do not broaden either existing role's column allowlist.

Provision a dedicated `oxenn_workspace_aeo_auditor` role with `BYPASSRLS` solely so it can inspect all tenants. It must remain read-only, have no role memberships, own no database/schema/application relation, have no write or sequence privileges, and have no access to unrelated application tables or executable application `SECURITY DEFINER` functions. Store a direct, TLS-protected connection URL in the environment-scoped secret `OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL` in both `database-migration-rehearsal` and `production-database-migrations`. Also provide `OXENN_WORKSPACE_MIGRATION_DATABASE_URL` to the preflight step. The script verifies that both URLs target the same host, port, and database. The rehearsal secrets must target only the isolated rehearsal branch; the production secrets must target only Production.

The auditor may read only these columns:

- `public.aeo_analyses`: `id`, `tenant_id`.
- `public.faq_opportunities`: `id`, `tenant_id`, `aeo_analysis_id`, `question_text`.
- `public.kg_alignments`: `id`, `tenant_id`, `aeo_analysis_id`.

Do not grant table-wide `SELECT`, access to `analysis_details`, suggested answers, evidence, KG values, or any other columns. The preflight uses `question_text` only to group duplicate FAQ natural keys; it never prints question text or answer content. It verifies the auditor identity, forced RLS state, exact column grants, absence of write/sequence/unrelated privileges, and safe default routine EXECUTE ACLs for every role able to create routines in a schema visible to the auditor. It then checks for duplicate FAQ keys and orphaned or cross-tenant child-to-analysis references. It performs no writes and never deletes or repairs data. Any conflict blocks the migration until an operator resolves it without automatically deleting user data.

For a database where the role does not exist, the database owner can use this provisioning checklist. Set the password only through the approved Neon/secret-management interface; never place it in SQL or source control:

```sql
CREATE ROLE oxenn_workspace_aeo_auditor
  LOGIN BYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOREPLICATION NOINHERIT;

ALTER ROLE oxenn_workspace_aeo_auditor
  SET default_transaction_read_only = on;

ALTER ROLE oxenn_workspace_aeo_auditor
  SET row_security = on;

GRANT CONNECT ON DATABASE oxenn_workspace TO oxenn_workspace_aeo_auditor;
GRANT USAGE ON SCHEMA public TO oxenn_workspace_aeo_auditor;

-- PostgreSQL 14 and earlier may retain CREATE on public for PUBLIC. The
-- auditor inherits PUBLIC privileges, so remove that grant at the database level.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- Preserve migration capability after removing the PUBLIC grant.
GRANT CREATE ON SCHEMA public TO oxenn_workspace_migrator;

-- Verify the auditor cannot create objects in public (must return false).
SELECT has_schema_privilege('oxenn_workspace_aeo_auditor', 'public', 'CREATE') AS auditor_can_create_in_public;

GRANT SELECT (id, tenant_id)
  ON TABLE public.aeo_analyses TO oxenn_workspace_aeo_auditor;

GRANT SELECT (id, tenant_id, aeo_analysis_id, question_text)
  ON TABLE public.faq_opportunities TO oxenn_workspace_aeo_auditor;

GRANT SELECT (id, tenant_id, aeo_analysis_id)
  ON TABLE public.kg_alignments TO oxenn_workspace_aeo_auditor;
```

### Default privileges for future routines

PostgreSQL grants `EXECUTE` on newly created functions to `PUBLIC` by default,
including when there is no corresponding row in `pg_default_acl`. Global
default ACLs and schema-specific ACLs are separate: schema-specific grants
are added to the global defaults, and a schema-specific revoke cannot remove
the built-in/global `PUBLIC` grant.

Identify every role that can create routines in a non-system schema visible
to the AEO auditor. Run this as a database owner, using the explicit auditor
role name rather than the owner session's `current_user`:

```sql
SELECT creator.rolname AS creator_role, namespace.nspname AS schema_name
FROM pg_roles AS creator
CROSS JOIN pg_namespace AS namespace
WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')
  AND NOT starts_with(namespace.nspname, 'pg_toast')
  AND NOT starts_with(namespace.nspname, 'pg_temp_')
  AND has_schema_privilege('oxenn_workspace_aeo_auditor', namespace.oid, 'USAGE')
  AND has_schema_privilege(creator.oid, namespace.oid, 'CREATE')
ORDER BY namespace.nspname, creator.rolname;
```

For every creator role returned, remove default function `EXECUTE` for both
`PUBLIC` and the AEO auditor. Repeat the schema-specific statements for each
schema returned. The migrator is a known creator because the provisioning
above grants it `CREATE` on `public`:

```sql
ALTER DEFAULT PRIVILEGES FOR ROLE oxenn_workspace_migrator
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE oxenn_workspace_migrator
  REVOKE EXECUTE ON FUNCTIONS FROM oxenn_workspace_aeo_auditor;
ALTER DEFAULT PRIVILEGES FOR ROLE oxenn_workspace_migrator IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE oxenn_workspace_migrator IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM oxenn_workspace_aeo_auditor;
```

The two global revokes remove PostgreSQL's built-in `PUBLIC` default and any
global direct grant to the auditor; run them once for each creator role. The
two schema-specific revokes remove additional grants recorded for that schema;
run them for each creator-role/schema pair. Apply these statements as a
superuser or a role allowed to alter defaults for that creator. Quote
identifiers safely when substituting role and schema names. The preflight
checks `PUBLIC`, the AEO auditor, and roles the auditor can exercise through
INHERIT/SET membership. Existing executable `SECURITY DEFINER` routines are
checked separately; do not blanket-revoke `EXECUTE` on existing functions. If a
new routine must be callable by the application, add an explicit
`GRANT EXECUTE ON FUNCTION` for its exact identity signature to the smallest
required application role as part of that routine's migration; do not restore
a broad default grant.

Before considering the role ready, inventory every non-system SECURITY DEFINER
function that the auditor can execute. This uses the same effective privilege
checks as the AEO preflight:

```sql
SELECT
  namespace.nspname AS schema_name,
  routine.oid::regprocedure AS function_signature
FROM pg_proc AS routine
JOIN pg_namespace AS namespace ON namespace.oid = routine.pronamespace
WHERE namespace.nspname NOT IN ('pg_catalog', 'information_schema')
  AND NOT starts_with(namespace.nspname, 'pg_toast')
  AND NOT starts_with(namespace.nspname, 'pg_temp_')
  AND has_schema_privilege(
    'oxenn_workspace_aeo_auditor',
    namespace.oid,
    'USAGE'
  )
  AND routine.prosecdef
  AND has_function_privilege(
    'oxenn_workspace_aeo_auditor',
    routine.oid,
    'EXECUTE'
  );
```

The query must return no rows. Review each result and its application callers
before changing privileges. For a function whose execution is not required,
revoke the inherited PUBLIC grant using its exact identity signature, for
example:

```sql
REVOKE EXECUTE ON FUNCTION public.example_function(uuid, text) FROM PUBLIC;
```

If EXECUTE was granted directly to the auditor, revoke that direct grant as
well. If an application role legitimately needs the function, replace the
broad PUBLIC grant with an explicit grant to only the required application
role(s), then test those callers before rerunning the inventory. Do not run a
blanket REVOKE EXECUTE ON ALL FUNCTIONS; it can break unrelated application
behavior. Repeat the inventory after provisioning and require zero executable
non-system SECURITY DEFINER functions before the preflight is allowed to pass.

This is a DBA provisioning checklist, not an application migration. If the role already exists, inspect its memberships, database/table/column grants, ownership, and role configuration before changing it; the GRANT statements do not remove older privileges. If the secret or exact grants are absent, the preflight fails closed and no Workspace migration is started. Never substitute the migration role, Knowledge Graph auditor, or Website-domain auditor URL.

## Global Website-domain collision preflight

The Production Database Migrations workflow runs a separate, read-only global Website-domain collision inventory before applying Workspace migrations. It must not broaden the Knowledge Graph auditor's four-table column allowlist. Use a separate dedicated role and credential:

| Role | RLS behavior | Required permissions | Purpose |
| --- | --- | --- | --- |
| oxenn_workspace_domain_auditor | BYPASSRLS | Column-level SELECT only on public.websites: id, organization_id, domain, deleted_at | Detect duplicate canonical-domain claims across every Workspace, including soft-deleted rows, before migration 0023 |

Provision this role separately on the exact oxenn_workspace database and direct Neon endpoint for each protected database environment. Do not use it for application runtime, migrations, Knowledge Graph auditing, or any write operation. Store a branch-specific URL in the OXENN_WORKSPACE_DOMAIN_AUDIT_DATABASE_URL secret in both the database-migration-rehearsal and production-database-migrations environments. The rehearsal secret must target only the isolated rehearsal branch; the production secret must target only Production. Never reuse either credential across environments. The role must be LOGIN BYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT, have default_transaction_read_only=on, have no role memberships, own neither the database nor application tables, and have no write privileges or read grants beyond the four approved Website columns.

For a database where the role does not exist, the database owner can use this provisioning checklist. Set the password only through the approved Neon/secret-management interface; never place it in SQL or source control:

    CREATE ROLE oxenn_workspace_domain_auditor
      LOGIN BYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE
      NOREPLICATION NOINHERIT;

    ALTER ROLE oxenn_workspace_domain_auditor
      SET default_transaction_read_only = on;

    ALTER ROLE oxenn_workspace_domain_auditor
      SET row_security = on;

    GRANT CONNECT ON DATABASE oxenn_workspace TO oxenn_workspace_domain_auditor;
    GRANT USAGE ON SCHEMA public TO oxenn_workspace_domain_auditor;
    GRANT SELECT (id, organization_id, domain, deleted_at)
      ON TABLE public.websites TO oxenn_workspace_domain_auditor;

The workflow validates the dedicated role, both connection URLs' exact endpoint identity and allowed query options, TLS, BYPASSRLS, read-only default, lack of memberships or application-object ownership, and the exact four Website column grants. It also rejects read or write grants on every non-system application schema, non-public schema usage, and executable SECURITY DEFINER functions before reading Website rows. It groups all rows by canonical domain without filtering deleted_at. Any duplicate aborts the migration before pnpm db:migrate runs; the workflow reports the conflicting Website and Workspace IDs for operator resolution. Do not auto-delete, merge, or reassign claims. If the secret or exact grants are absent, the preflight fails closed and no Workspace migration is started.

## Migration ordering

1. Run the global `audit` before Workspace migrations. This checks the existing `entity_relationships` integrity targeted by migration 0017, the KG source/target endpoint integrity targeted by migration 0019, RLS, and role boundaries. Before migration 0018, canonical-resolution columns are reported as unavailable; that is expected.
2. Migration 0017 contains a preflight query that executes under the migration role's RLS context; do not treat that block as a global view because it may not see other tenants. The dedicated auditor performs the global endpoint and duplicate checks before migration. Migration 0017's composite foreign keys and partial unique index remain authoritative, and PostgreSQL validates them before they can be accepted.
3. Keep migration 0018 schema-only. It adds canonical-resolution columns, indexes, foreign keys, and checks. It must not execute a global canonical-entity `UPDATE`.
4. Let migration 0019 install the tenant-composite KG endpoint foreign keys. PostgreSQL validates existing rows when adding these constraints and aborts the migration on a missing or cross-tenant endpoint. Do not rely on an RLS-filtered `DO` block to count global rows.
5. After migration 0017 remains recorded and migrations 0018 and 0019 have been applied, run `backfill` without `--apply` and inspect the aggregate dry-run.
6. Apply only after the dry-run is clean and the operator explicitly confirms `--confirm-database oxenn_workspace`. The tool rechecks the schema, constraints, RLS state, auditor role, and migrator role before writing.

The repository's migration runner remains the only Workspace migration path. This Backfill is a separate, explicit data-maintenance command; it does not edit the Drizzle journal or execute schema migrations.

## Pre-merge rehearsal of PR #155

Migration 0017 is already present on `main`. PR #155 currently contributes the pending migrations 0018 and 0019. The ordinary main-only migration workflow cannot rehearse those pending files while PR #155 remains unmerged, so use the separate **Workspace KG Migration Rehearsal** workflow after PR #156 has been reviewed and merged into `main`.

The rehearsal workflow is deliberately separate from the Production migration workflow:

1. Dispatch it from `main` with the exact reviewed head SHA of the still-open PR #155 and set `confirm_rehearsal=true`.
2. It verifies that PR #156 is merged into the checked-out `main` revision, and that PR #155 is still open, non-draft, based on `main`, and has exactly the supplied head SHA.
   Do not push new commits to PR #155 while the rehearsal is running. The workflow revalidates its state and exact head SHA after migrations; if it changes, the run is invalid. Because a completed migration is not automatically undone by a later failed validation, reset/discard that rehearsal branch from a clean `main`-derived snapshot before retrying with a new SHA. Before using a successful run as a merge gate, compare the SHA in its summary with the current PR #155 head once more.
3. It fetches that exact PR #155 revision and merges it into the runner's temporary checkout with `--no-commit`. It never pushes, updates a Git branch, or merges PR #155.
4. It uses only the protected `database-migration-rehearsal` environment, validates the three core Workspace URLs against the environment's pinned endpoint host and dedicated roles, then separately validates the AEO auditor URL against the migration URL's direct host, port, database, and dedicated role before running the global read-only Knowledge Graph integrity audit (`pnpm db:kg-integrity audit`), the read-only AEO persistence preflight (`pnpm db:aeo-persistence-preflight`), and applying the combined Workspace migration chain.
5. It does not run the Backfill. After a successful schema rehearsal, the database owner must grant the four canonical-resolution columns to the auditor on the rehearsal branch. Then dispatch **Workspace KG Canonical Backfill** from `main` with `operation=dry-run`, review the aggregate classifications, and retain the dry-run result for the PR #155 merge decision.

Before dispatch, the `database-migration-rehearsal` GitHub Environment must be protected and populated with rehearsal-branch-only credentials for `OXENN_WORKSPACE_RUNTIME_DATABASE_URL`, `OXENN_WORKSPACE_MIGRATION_DATABASE_URL`, `OXENN_WORKSPACE_AUDIT_DATABASE_URL`, and `OXENN_WORKSPACE_AEO_AUDIT_DATABASE_URL`. The AEO auditor URL must use the dedicated `oxenn_workspace_aeo_auditor` role and target the same isolated rehearsal endpoint and database as the migration URL. It must also define the non-secret environment variable `OXENN_WORKSPACE_REHEARSAL_ENDPOINT_HOST` to the exact host of the isolated rehearsal branch's dedicated compute endpoint. The URL host check is an explicit fail-closed guard; do not point these secrets or this variable at Production. The rehearsal branch and its auditor role/credentials must be provisioned separately by the database owner. This PR does not create a Neon branch, provision roles, or change database credentials.

The ordinary `Production Database Migrations` and `Workspace KG Canonical Backfill` workflows also require an environment-specific expected endpoint host: `OXENN_WORKSPACE_REHEARSAL_ENDPOINT_HOST` in `database-migration-rehearsal`, and `OXENN_WORKSPACE_PRODUCTION_ENDPOINT_HOST` in `production-database-migrations`. These values must contain only the direct compute hostname for the respective Neon branch. Both workflows fail closed when the expected host is absent or does not match the selected environment's connection URLs. The Production host variable must never be copied into the rehearsal environment, or vice versa.

The rehearsal workflow contains no Production target, Production environment, or Production credentials. A successful workflow run proves only that the exact PR #155 migrations applied to the isolated rehearsal database. It does not authorize Production migration or Backfill, and it does not by itself authorize merging PR #155 until the separate read-only Backfill dry-run has also been reviewed.

## Backfill transaction behavior

The tool discovers tenant IDs through the auditor but never writes using that connection. It processes each tenant in its own `SERIALIZABLE` transaction using the ordinary `oxenn_workspace_migrator` role and `SET LOCAL app.current_tenant_id`.

Before each transaction, it acquires the same transaction-lock key used by `src/services/knowledge-graph/graph-write-lock.ts` (`oxenn:tenant-graph-write`). This serializes the Backfill with graph mutations that use the repository's graph-write lock. Each tenant transaction then:

1. Counts existing matched, unresolved, ambiguous, and total rows.
2. Finds active canonical entities within the same tenant using normalized name and exact entity type.
3. Marks a row `matched` only when exactly one canonical candidate exists.
4. Leaves zero-candidate rows `unresolved`.
5. Marks rows with multiple candidates `ambiguous`.
6. Never rewrites rows already marked `matched`.
7. Recounts and verifies total-row preservation and exact status reconciliation before commit.

A failed tenant transaction is rolled back. Tenant transactions that already committed remain committed; rerunning the command is safe because the Backfill is idempotent. The command stops on any failed reconciliation and runs a new global audit after all tenants complete. Do not report success unless the post-Backfill audit has zero invalid matched references, zero invalid statuses, zero unmatched classification mismatches, and zero missing or cross-tenant relationship endpoints.

The advisory lock coordinates application graph writers that use the shared graph-write-lock helper. Run the command in the controlled migration window and do not run independent bulk writers against these tables at the same time.

## Required verification

The command verifies:

- Exact database and PostgreSQL role identity for both connections.
- Auditor `BYPASSRLS`, forced read-only transaction/session configuration, no role memberships, no table ownership, no write privileges, and exact column grants.
- Migrator has no `BYPASSRLS`, no elevated role flags, and the tenant-scoped graph read/update privileges needed by the Backfill.
- RLS is both enabled and forced on `entities`, `entity_relationships`, `kg_entities`, and `kg_relationships`.
- Migration 0018 resolution columns and checks, plus migration 0019 validated tenant-composite constraints, before any Backfill write.
- Per-tenant serializable transaction context, lock ordering, row-count reconciliation, rollback on failure, and a final global audit.

Run the unit tests with:

```sh
pnpm exec vitest run --project unit tests/unit/scripts/database/kg-migration-integrity.test.ts
pnpm run typecheck
pnpm run lint
```

A successful dry-run is not permission to apply the Backfill. The `--apply` flag and exact database confirmation are required on every write invocation. Production execution remains subject to the separate manual Production workflow and explicit operator approval.
