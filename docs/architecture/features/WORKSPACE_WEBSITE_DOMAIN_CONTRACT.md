# OXENN Workspace–Website Domain Contract

**Status:** Owner-approved domain direction; documentation baseline updated 2026-12-05  
**Repository baseline reviewed:** `main@54cafdc7813b2581130764e9c739091e1cd1923e`  
**Related records:** Stele `KNOW-139`, `DOC-99`, `TASK-106`, `DOC-140`  
**Implementation status:** Contract baseline with partial schema/runtime enforcement. Section 6 records the current implementation and remaining acceptance gaps; the presence of a migration in Git does not mean it has been applied to an operational database.

## 1. Canonical decision

OXENN has no Project domain entity. Do not introduce a `projects` table, model, API resource, selector, scope identifier, quota dimension, or separate purchase unit called Project.

The canonical website ownership chain is:

```
User
  └── Workspace (organizations; tenant and data-isolation boundary)
        └── at most one Website (exactly one on successful new paid provisioning)
              └── Pages
```

A user may participate in more than one Workspace through `organization_members`. That does not merge their data. Each Workspace remains an independent tenant and data silo.

## 2. Onboarding and entity meaning

1. Registration creates the user identity and credentials only; it does not create a Workspace, Website, Brand, membership, subscription, or tenant-scoped session.
2. After email verification, a user with no provisioned Workspace may enter an authenticated user-only session and is routed through the mandatory first-run onboarding gate.
3. The user selects the individual brand/business context and submits the Website, initial Brand, and required business-profile details before pricing/checkout. These inputs remain an onboarding draft until a server-validated order is created.
4. The server normalizes and validates the Website identity, checks/reserves the domain, calculates and stores the immutable quote, and initiates payment only from the server-owned order. A browser redirect or client-side success state is not proof of payment.
5. Only after authoritative server-to-server verification of the exact order payment may the server provision the Workspace, its first Website, the initial Brand context, the creator's owner/admin membership, and subscription/entitlements through one idempotent fulfillment boundary. The normal tenant-scoped dashboard becomes available only after that aggregate commits and is attached to the authenticated session.

For newly onboarded customers, Workspace creation and initial Website/Brand provisioning are one post-payment lifecycle boundary, not separate signup and later My Brand steps. Failed, pending, unknown, or mismatched payment outcomes must not provision a Workspace. Existing/legacy empty Workspaces may remain in the database during migration or an explicitly approved exception, but they are not a completed new paid-onboarding state. This lifecycle is governed by `PAID_ONBOARDING_AND_MULTI_WORKSPACE_CONTRACT.md`; if the two documents ever diverge, the paid-onboarding contract controls payment timing while this document controls Website cardinality, ownership, immutability, and tenant isolation.

### Brand relationship — implementation boundary

Brand remains a business-identity and intelligence context. The current schema stores `brands.organization_id` and `brands.canonical_domain`; Website stores `websites.organization_id`, `domain`, and `normalized_url`. Both are tenant-owned, but the reviewed schema does not define a direct Brand-to-Website foreign key.

The paid onboarding flow collects and provisions the initial Brand context in the same fulfillment boundary as the Workspace and first Website. The exact relational enforcement of the Brand-to-Website association (for example, an explicit Website reference versus a validated canonical-domain association) remains a Stage 3 design item. Do not claim a database relationship that the current schema does not implement, and do not invent additional Brand/Website cardinalities without an owner-approved decision.

## 3. Cardinality and ownership invariants

| Relationship | Required invariant |
|---|---|
| User ↔ Workspace | Membership is explicit and role-authorized through `organization_members`. |
| Workspace ↔ Website | At most one across active and soft-deleted states. A newly provisioned paid Workspace receives exactly one initial Website atomically; a legacy or explicitly exceptional empty Workspace is not a completed new paid onboarding state. A Website belongs to exactly one Workspace. |
| Website → Pages | One Website may have many Pages. Every Page belongs to that Website and the same Workspace. |
| Workspace → Brand context | Brand records are tenant-owned by the Workspace. The active onboarding path resolves one primary Brand context for its Website; direct FK/cardinality enforcement remains a Stage 3 design item. |

The at-most-one rule includes soft-deleted Website identities. Soft deletion does not free the Workspace to acquire a second Website. Website identity must also be globally unique across OXENN's Workspaces: a canonical hostname already claimed by any Workspace cannot be claimed by another, including while its Website row is soft-deleted. The unconditional unique index `idx_websites_domain`, introduced by Drizzle migration `0023_robust_luckman`, enforces this platform-wide canonical-hostname claim across active and soft-deleted rows; the per-Workspace unique index `idx_websites_organization` separately enforces the one-Website-per-Workspace rule. The canonical hostname normalization rule is defined by the shared `normalizeWebsiteUrl` helper and must be applied consistently before reservation and persistence. Recovery is possible only by explicitly restoring the same Website row for the owning Workspace, preserving `id`, `organization_id`, `domain`, and `normalized_url`; the operation must be idempotent and must not implicitly restore independently deleted Pages. Until a tenant-scoped restore operation exists in the repository/API, user-facing Website soft deletion must not be exposed. The `domain` and `normalized_url` values are immutable after creation: repository/API updates and direct PostgreSQL updates must both reject changes. Migration `0028_website_identity_immutable` enforces this at the database boundary with a `BEFORE UPDATE` trigger; it raises SQLSTATE `23514` when either value changes and permits unrelated lifecycle metadata updates. Domain changes and Website replacement are unsupported.

## 4. Workspace as a strict data silo

The Workspace is the operational, informational, authorization, and storage boundary for all OXENN data associated with its Website.

This includes, where applicable:

- Website and Page inventory, crawl jobs, crawl results, snapshots, and monitoring state;
- SEO, AEO, GEO, technical-audit, and site-architecture inputs and outputs;
- Brand context, prompts, AI observations, citations, entities, and competitor-analysis records;
- evidence, ingested documents, embeddings, recommendations, reports, execution history, and derived metrics;
- subscription entitlements, usage records, and audit/provenance metadata belonging to that Workspace.

Required behavior:

1. Every tenant-owned read/write path derives Workspace identity from authenticated server context. Client-supplied tenant identifiers are not authoritative.
2. Repositories, Server Actions, API routes, workers, scheduled jobs, caches, exports, and downstream consumers must enforce the same Workspace boundary.
3. Data from one Workspace must not be read, exposed, copied, moved, or made available in another Workspace—even when the same user is a member of both.
4. A cross-Workspace lookup or mutation fails closed and must not reveal whether the foreign record exists.
5. Derived outputs retain their source Workspace and Website attribution. Evidence also retains source type, provenance, creation time, and the target record/run where applicable.
6. External competitor URLs are comparison inputs. They do not become Pages or additional managed Websites in the customer's Workspace.
7. Sending Workspace data to an external AI, crawl, analytics, or other provider is an external data-processing boundary, not an implied exception to isolation. It requires a separately approved provider, purpose, payload, retention, and privacy policy. This contract does not authorize provider egress.

## 5. Operations and Optimization Scope

An Operation is a capability. An OperationRun is one concrete invocation, if and when durable run persistence is implemented. An Optimization Scope is an immutable value attached to one run; it is not a separate entity or permanent property of a Website.

Each Website-scoped run belongs to exactly one Workspace and targets exactly that Workspace's active canonical Website. Legacy or explicitly exceptional Workspaces may have no Website, in which case Website-scoped runs cannot be accepted. A newly provisioned paid Workspace must receive its initial Website in the same post-payment fulfillment operation; it does not wait for a later My Brand connection. Supported scope forms remain:

- `whole_website`: targets the canonical Website; caller-supplied Page IDs are not accepted as a substitute for the Website target.
- `single_page`: targets exactly one existing Page belonging to the run's Website and Workspace.
- `selected_pages`: targets an explicit, normalized set of existing Pages, all belonging to the same Website and Workspace. A one-Page set normalizes to `single_page`.

The server resolves the Workspace and Website from trusted context. A raw URL is not a Page identity. A scope is immutable once a run is accepted/queued; changing the target creates a new run. Retries of the same accepted invocation remain attempts of that run.

Brand-only intelligence remains Brand/Workspace-scoped and must not receive a fabricated Page or Website target merely to fit a Website-scoped run. It is still subject to the same strict Workspace data boundary.

## 6. Current repository facts and Stage 3 gaps

The domain/schema observations below were originally re-verified against `main@54cafdc7813b2581130764e9c739091e1cd1923e`; the onboarding/provisioning code paths were cross-checked against PR #200's base commit `main@c294863761fd5d1c49e3783728f88df2a9a24f3b`:

1. No Project domain model or Project-named path exists under `src/`, `database/`, or `tests/`. `database/schema/index.ts` contains no Project definition or reference.
2. `organizations` is the current Workspace/tenant root. `organization_members` links users to Workspaces.
3. `brands` and `websites` both carry `organization_id`; the current schema has no direct Brand-to-Website FK.
4. Migration `0020_majestic_stark_industries.sql` drops the former partial domain/organization index and creates the unconditional unique index `idx_websites_organization` on `websites(organization_id)`. The current Drizzle schema declares this index without a soft-delete predicate, so it covers active and soft-deleted Website rows and enforces at most one Website per Workspace. At PR #200's base commit, global uniqueness of `websites.domain` was not enforced; this PR adds the unconditional unique index `idx_websites_domain` through migration `0023_robust_luckman`, covering active and soft-deleted rows. The index protects permanent Website claims but does not yet serialize temporary order-bound reservations against permanent claims. The migration also contains read-only preflight queries for existing violations, but their RLS visibility is limited as explained below; they are not a globally reliable fail-closed guard. The schema can represent a Workspace with zero Website rows for legacy/exceptional cases, but that is not a valid completed new paid-onboarding state.
5. Migration 0020 also adds the composite `pages(website_id, organization_id) → websites(id, organization_id)` foreign key and the equivalent composite ownership FK for `monitoring_configs`. These constraints are declared in the current schema and protect direct SQL writers from cross-Workspace Website references. They still require positive/negative disposable-PostgreSQL test evidence before being treated as validated operational behavior.
6. At PR #200's base commit, `GuidedBrandOnboarding.finish` / `completeBrandOnboardingAction` creates the Workspace, Website, Brand, membership, and session binding atomically before authoritative payment verification. Separately, `createWorkspaceAction(name, websiteUrl)` creates a Workspace, Website, and administrator membership but does not create the initial Brand or require a paid-order check; it also requires an existing Workspace session. These are current implementation paths, not approved alternatives to the paid lifecycle: new customer provisioning must be routed through one server-owned fulfillment boundary that verifies payment and atomically creates the complete initial aggregate.
7. The existing `normalizeWebsiteUrl` helper in `src/core/utils/website-url.ts` parses HTTP(S) URLs (or treats bare hostnames as HTTPS), relies on WHATWG URL parsing for hostname normalization/IDNA conversion, lowercases hostnames, removes a trailing dot, strips a leading `www.` whenever the remainder has a registrable domain according to `tldts`; it retains the prefix only when the remainder has no registrable domain (for example, a bare public suffix such as `com` or `co.uk`) and retains other subdomains. It ignores path/query/fragment and port for the canonical `domain` key while preserving the normalized origin in `normalizedUrl`. This helper is the current canonicalization source; it does not itself provide global uniqueness or serialize competing reservations and permanent claims.
8. Custom migration `0028_website_identity_immutable.sql` installs `public.prevent_website_identity_mutation()` and the `websites_identity_immutable` trigger. The trigger rejects direct SQL changes to either `domain` or `normalized_url`, including on soft-deleted rows, while allowing status, timestamps, audit fields, and soft-delete metadata to change. The PostgreSQL isolation suite is extended to verify both rejected identity mutations and an allowed metadata update. The Drizzle migration was generated with `drizzle-kit generate --custom`; the trigger remains migration-owned because Drizzle's table schema declarations do not model triggers.


### RLS qualification for the Migration 0020 preflight

Migration `0005_force_rls.sql` enables and forces row-level security on `websites`, `pages`, and `monitoring_configs`; their tenant policies filter rows by `app.current_tenant_id`. The production migration workflow requires the dedicated Workspace migrator to have no elevated role flags, including `rolbypassrls`, and `src/core/database/migrator.ts` does not establish a tenant context. Migration 0020 neither sets `app.current_tenant_id` nor temporarily disables RLS before its read-only `EXISTS` queries. Under that supported non-`BYPASSRLS` execution identity, those preflight queries can be filtered by FORCE RLS and cannot establish that all Workspaces were checked. They must not be described as a globally visible or fail-closed preflight, and a clean preflight result is not proof that no legacy violations exist.

This visibility limitation does **not** remove the database constraints. The unconditional unique-index build on `websites(organization_id)` rejects duplicate Website rows, and creation/validation of the composite Page and monitoring foreign keys rejects cross-Workspace references. Those DDL integrity checks—not the RLS-filterable preflight queries—are the enforcement boundary. Disposable-PostgreSQL verification must seed invalid fixtures outside the migrator identity, then execute the migration using the supported non-`BYPASSRLS` role with FORCE RLS enabled and assert that the unique-index or foreign-key DDL fails. Also prove that a valid legacy/exception Workspace with zero Websites and valid same-Workspace references is accepted as a schema-compatibility case; this does not authorize an empty Workspace in new paid onboarding. Do not use the preflight query result as the failure oracle. Do not rewrite historical migration 0020 in this documentation-only PR; any future RLS-safe diagnostic preflight requires a separately designed, lock-aware approach and explicit approval.

These are repository/schema observations, not statements about the live operational database.


### DNS ownership challenge security

A first-run DNS proof is a short-lived, session-bound challenge, not a client-generated authorization. The challenge token is signed with the independent server-only `DOMAIN_VERIFICATION_SECRET`; the user's session credential is never used as an HMAC key. Each challenge has a random UUID and nonce, and its persisted record binds the user, SHA-256 session-token hash, canonical domain, SHA-256 nonce hash, expiry, and consumption state. Raw session tokens and raw nonces are not persisted.

The server accepts a DNS proof only when the token signature and payload are valid, the persisted challenge matches the authenticated user/session/domain and remains unexpired and unconsumed, and the exact TXT value is present. After DNS succeeds, a conditional database update consumes the challenge atomically; concurrent replays cannot both succeed. Missing, mismatched, expired, consumed, or cross-session challenges fail closed and require a new challenge. DNS verification remains distinct from paid fulfillment and never provisions a Workspace by itself.

## 7. Stage 3 acceptance gates

Stage 3 is not accepted until all of the following are evidenced:

- Registration and email verification create only the user identity; no new customer Workspace is provisioned before the required payment is authoritatively verified.
- Successful payment provisions the new Workspace, first Website, initial Brand context, owner membership, subscription/entitlements, and active-session binding through one idempotent atomic fulfillment boundary. A failure rolls back the aggregate and leaves the paid order recoverable; it must not leave a partially provisioned tenant.
- Legacy zero-Website Workspaces may remain representable at the database level, but they are not considered successfully completed new paid onboarding.
- The unconditional unique index `idx_websites_organization` is already present in migration 0020 and the canonical schema; it enforces one Website per Workspace across active and soft-deleted rows. Verify that its DDL rejects duplicate rows under the supported non-`BYPASSRLS` migration identity in disposable PostgreSQL. The separate platform-wide canonical-hostname constraint is now declared as `idx_websites_domain` in the canonical schema and migration `0023_robust_luckman`; verify that its DDL rejects duplicate active and soft-deleted claims in disposable PostgreSQL. Before any operational application, perform a read-only cross-tenant collision inventory and a disposable-database rehearsal; do not automatically resolve existing collisions. Migration 0020's read-only preflight queries exist but are not globally fail-closed under FORCE RLS; follow the RLS qualification above and do not treat their result as the test oracle. Do not create a duplicate migration.
- Brand-to-Website association semantics are explicitly resolved and enforced consistently; documentation does not overstate the current schema.
- The composite Page→Website and monitoring_configs→Website foreign keys from migration 0020 are present in the canonical schema; verify valid inserts and cross-Workspace rejection in disposable PostgreSQL tests.
- Page ownership cannot be reassigned across Websites or Workspaces through repository, API, worker, or direct SQL paths.
- Repository/API updates and direct PostgreSQL updates both reject changes to `domain` and `normalized_url`; permitted non-domain metadata updates remain valid.
- A soft-deleted Website is restored by reviving the same row for the owning Workspace, preserving its identity and immutable URL fields; cross-Workspace restore is rejected and independent Page deletions are not implicitly undone.
- User-facing Website deletion remains unavailable until that restore operation is implemented.
- Tenant ownership inventory, RLS policies, background jobs, caches, evidence, and downstream records are verified against the Workspace boundary.
- Positive and negative disposable-PostgreSQL tests prove that migration-0020 unique-index DDL rejects duplicate Website rows and composite-FK DDL rejects cross-Workspace Page/monitoring references when run with the supported non-`BYPASSRLS` migration role and FORCE RLS. The same suite verifies legacy/exception zero-Website schema compatibility, the new immutability guard, and tenant-scoped Restore behavior; this schema compatibility must not be interpreted as approval to provision an empty Workspace in the new paid flow. Separately test the future global canonical-hostname unique constraint, including helper-defined normalization collisions and retained soft-deleted Website claims. The read-only preflight queries are not a reliable all-tenant failure oracle. Tests must not silently pass with zero discovered tests.
- Scope contracts validate the Website and Page targets described above. No Project identifier or Project abstraction is introduced.

Any required schema change must be preceded by a read-only data inventory and disposable-database rehearsal. Production or operational database migrations, backfills, and DDL/DML require a separate explicit authorization. This documentation update does not authorize them.

## 8. Stage 4 dependency

Stage 4 may complete planning and non-mutating design preparation against this contract. Its implementation Gate remains blocked until Stage 3 acceptance evidence is recorded. Stage 4 must not create a Project selector, Project quota, Project purchase scope, or multi-Website Workspace flow.
