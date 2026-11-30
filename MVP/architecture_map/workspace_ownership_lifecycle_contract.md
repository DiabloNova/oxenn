# Workspace Ownership and Lifecycle — Architecture Contract Draft

**Status:** IN_PROGRESS — decision-gated architecture draft; not yet owner-approved  
**Date:** 2026-11-30  
**Repository:** DiabloNova/oxenn  
**Working branch:** feat/workspace-ownership-lifecycle-2026-11-30  
**Scope:** User, Workspace, membership, Workspace lifecycle and billing boundaries, Brand ownership, session selection, and tenant isolation.

> This document records verified repository behavior and proposes target invariants for owner review. It does not authorize production database operations, payment-provider setup, deployment, or merging. No schema or runtime implementation should proceed past the explicitly confirmed requirements until the open product decisions below are resolved.

## 1. Authority and conflict handling

The owner-approved MVP Product Specification and Product Architecture remain the product-scope authorities. This contract is subordinate to them and to explicit, later owner decisions.

The current owner decisions relevant to this work are:

1. A User may own multiple Workspaces.
2. Each Workspace has an independent payment/subscription; payment for one Workspace must not activate another Workspace owned by the same User.
3. Workspace data and service access must remain isolated between Workspaces, including Workspaces owned by the same User.
4. Each Brand belongs to exactly one User and exactly one Workspace.
5. Username is a User-level identifier and is independent of email, Brand name, Workspace name, and domain.
6. A Workspace and a Brand are distinct domain concepts. Existing Brand Intelligence behavior must not be repurposed or broken by assumption.

The repository's Product Architecture currently describes an initial customer experience that may be limited to one Workspace and one product/service profile. That statement conflicts with the later owner decision that one User may own multiple Workspaces. The implementation must follow the later explicit owner decision, while the canonical product/architecture documentation should be reconciled in a separately reviewed documentation change. Do not silently broaden other MVP scope.

The Product Specification also leaves Workspace roles and task ownership as owner decisions. This contract therefore distinguishes confirmed constraints from proposals that still require confirmation.

## 2. Verified current repository baseline

The following observations were checked against the branch's base commit, a6b2a5f7fb23a03e66bfb894d956b9650b9f7bee.

### 2.1 User, Workspace, and membership

- The organizations table is the current Workspace/Tenant root.
- organization_members is a many-to-many membership relation and currently stores workspace roles such as workspace_admin and viewer; super_admin is also present in the role model.
- The organizations schema has no explicit owner_user_id and no dedicated lifecycle status. It has deleted_at and a plan field.
- created_by and updated_by default to the string system in the inspected schema definitions. They are not a reliable source for assigning ownership to existing Workspaces.
- createWorkspaceAction creates an organization and gives the caller workspace_admin membership. The inspected flow does not establish a separate owner relation or enforce a paid activation.
- switchWorkspaceAction exists server-side and checks membership, but the inspected DashboardTopbar still uses hard-coded demo Workspace choices and local UI state instead of the server action.
- loginAction selects a membership with LIMIT 1 and no explicit ordering. Email verification selects the oldest membership. These are inconsistent selection policies.
- Account deactivation closes a Workspace when the departing user is its final active workspace_admin. There is no separate owner-transfer workflow in the inspected action.

Relevant source:
- database/schema/organization-table.ts
- database/schema/organization.ts
- database/schema/index.ts
- src/app/actions/workspace.ts
- src/app/actions/account.ts
- src/app/actions/auth.ts
- src/components/navigation/DashboardTopbar.tsx

### 2.2 Billing and entitlement

- tenant_subscriptions is keyed by tenant_id and contains plan, status, billing cycle, start/end dates, amount, and currency. The inspected schema does not establish a single-row-per-tenant constraint.
- tenant_quotas and credit_transactions are also tenant-scoped.
- SubscriptionService resolves a tenant subscription using a limit-one query. If no subscription row exists, it returns the Free plan with Active status and a synthetic rolling 30-day date range; it does not create a subscription row in that fallback path.
- Expired and canceled records are mapped to Free/expired in the inspected service. Other stored status and plan strings are not fully validated there.
- checkEntitlement compares entitlement values to boolean true even though some entitlement fields are numeric or unlimited. This makes numeric/unlimited feature checks incorrect if those keys are passed to the boolean checker.
- The inspected Billing page uses hard-coded plan, invoice, and quota display data and does not call SubscriptionService. The Invoice page is also not evidence of a verified payment flow.
- No payment checkout, verified payment webhook, or provider-backed activation path was identified in the inspected billing files.

Relevant source:
- database/schema/index.ts
- src/features/billing/services/subscription-service.ts
- src/features/billing/domain/plans.ts
- src/features/billing/domain/types.ts
- src/app/[locale]/dashboard/billing/page.tsx
- src/app/[locale]/invoice/page.tsx
- tests/unit/features/billing/subscription.test.ts

### 2.3 Brand and domain model

- The existing brands table is organization-scoped and stores Brand Intelligence data, including name, canonical_domain, aliases, industry, target markets, and properties.
- BrandRepository reads and writes that same brands table using organization_id and enforces the active tenant context. Its list operation supports multiple Brand records in one Workspace; no one-Brand-per-Workspace constraint was found in the inspected repository path.
- The existing Brand row does not contain an explicit User owner relation.
- Brand Intelligence actions currently select the first returned Brand when building the overview and may auto-provision a hard-coded demonstration Brand and mock associations when none exists.
- websites is a separate organization-scoped table. No direct foreign key from brands.canonical_domain to websites.domain was found in the inspected schema.
- Therefore, the existing Brand Intelligence table/repository is a real dependency and must not be replaced, renamed, or repurposed without a complete consumer and data-flow review.

Relevant source:
- database/schema/index.ts
- src/features/ai-intelligence/repositories/index.ts
- src/app/actions/brand-intelligence.ts
- src/features/ai-intelligence/domain/entities/brand-entity.ts

### 2.4 Authorization and isolation

- Workspace membership and tenant context are checked in server-side authorization and repository paths.
- The inspected authorization helper treats super_admin in the active Workspace as a cross-Workspace override. This is inconsistent with the Product Architecture requirement that Workspace roles be separate from platform-administrator roles and must be reconciled with the separate platform-admin ownership database model before changing authorization.
- TenantContextManager and tenant-scoped repository methods are central dependencies. Workspace changes must preserve RLS, tenant context, composite tenant constraints, and system-context boundaries.
- Isolation must cover more than dashboard routes: server actions, API routes, repositories, background jobs, queues, caches, vectors/RAG, and external integration paths.

Relevant source:
- src/services/auth/authorization.ts
- src/core/database/tenant-context/index.ts
- database/schema/index.ts
- database/drizzle/ migrations

### 2.5 Existing test coverage

- tests/unit/services/workspace/workspace.test.ts is a placeholder and does not currently exercise Workspace service behavior.
- tests/unit/features/billing/subscription.test.ts checks static plan constants; it does not exercise SubscriptionService resolution, payment, entitlement, or tenant isolation.
- Existing membership, invitation, account, and tenant-isolation tests provide useful coverage that must be preserved and expanded.
- New behavior must be tested at service/action and database-integration boundaries, not only through UI snapshots.

## 3. Target domain boundaries

The implementation must keep these concepts separate:

1. **User identity:** the authenticated person/account and User-level username.
2. **Workspace ownership:** the explicit legal/product owner relation for one Workspace.
3. **Workspace membership:** users who can access a Workspace, each with a scoped role.
4. **Workspace lifecycle:** whether a Workspace is pending activation, active, restricted, or closed.
5. **Workspace commercial contract:** the independent payment/subscription associated with that Workspace.
6. **Service entitlement:** the separately verified right to use a particular OXENN service/SKU within a Workspace, consistent with the MVP's independent-service requirement.
7. **Brand ownership:** the User owner and Workspace association for a Brand; this is not interchangeable with membership or Workspace ownership.
8. **Platform administration:** platform-level authority, distinct from ordinary Workspace membership and roles.

A paid Workspace activation must never implicitly activate another Workspace. Likewise, Workspace activation alone must not silently grant every separately sold service where the product catalog requires service-specific entitlements.

## 4. Proposed target invariants — owner confirmation required where marked

### 4.1 Workspace owner

**Proposal:** Each Workspace has exactly one explicit owner User, stored as a first-class relation rather than inferred from workspace_admin membership or created_by.

- One User may own multiple Workspaces.
- Ownership is distinct from membership role.
- Multiple workspace_admin members may exist without becoming owners.
- Ownership changes must use an explicit, auditable transfer operation.
- An owner must not be silently replaced by the oldest or first remaining administrator.
- The exact relationship between ownership and workspace_admin privileges remains an owner decision.

No existing Workspace owner may be backfilled from created_by or from an arbitrary membership row. Those sources are not authoritative in the current implementation.

### 4.2 Workspace lifecycle and deletion

**Proposal:** Add an explicit Workspace lifecycle state independent from deleted_at and independent from subscription status.

Candidate Workspace states for discussion:
- pending_payment
- active
- restricted
- suspended
- closed

Subscription states are a separate state machine and may include active, past_due, canceled, expired, or other provider-supported states after the commercial model is finalized.

The exact state names, allowed transitions, grace period, recovery behavior, data-retention period, and administrative access during restriction require owner approval. Soft deletion must not be used as a substitute for payment expiry or temporary suspension.

### 4.3 Independent Workspace payment and service entitlements

**Confirmed:** Each Workspace has its own independent payment/subscription and payment for one Workspace must not activate another.

**Architecture requirement:** Keep Workspace activation/payment separate from service-level SKU entitlements. The MVP Product Specification requires independent service selection and server-enforced entitlements; the Product Architecture says a Workspace-wide tier alone is insufficient to represent independent purchases.

Before implementation, confirm whether the Workspace payment is a base Workspace activation subscription in addition to separately purchased service SKUs, or whether the Workspace subscription itself is intended to include a defined service allowance. Do not assume one payment covers all services.

Any future payment flow must:
- verify payment server-side;
- bind the verified payment to exactly one Workspace and the intended commercial item;
- be idempotent under duplicate/retried provider events;
- never accept client UI state as payment proof;
- preserve a durable payment/entitlement history;
- prevent one Workspace's renewal, cancellation, refund, or expiry from mutating another Workspace.

### 4.4 Brand ownership

**Confirmed:** Each Brand belongs to exactly one User and exactly one Workspace.

The implementation must model both relations explicitly and enforce their consistency. It must not assume that Brand owner and Workspace owner are the same person unless the owner confirms that rule.

The allowed number of Brands per Workspace remains undecided. The current BrandRepository supports multiple Brand rows per Workspace, so a one-to-one constraint must not be added without an explicit product decision and a complete migration/consumer review.

The existing brands table and Brand Intelligence repositories must remain compatible unless a separately reviewed migration establishes a safe replacement or extension.

### 4.5 Workspace selection and sessions

- Workspace listing and switching must be based on server-validated memberships.
- Login and email verification must use one deterministic Workspace-selection policy.
- The default-selection policy must be explicit and stable; do not rely on unordered LIMIT 1.
- A switch must create/revoke or rotate session state safely and revalidate membership and Workspace lifecycle.
- The dashboard selector must not display demo Workspaces as if they were real memberships.
- A Workspace that is not eligible for normal access must not be selected as an active service context.

The exact default preference (explicit user default, last-used Workspace, or another owner-approved rule) remains open.

### 4.6 Platform administration

Workspace roles must not grant platform-wide authority. The existing super_admin cross-Workspace shortcut must be reconciled with the separate platform-admin ownership database and the Product Architecture rule that platform-administrator roles are separate.

Do not simply remove super_admin checks until all operator workflows, trusted platform-admin identity resolution, and tests are mapped. The target must prevent an ordinary Workspace membership row from granting global access.

## 5. Safe migration and rollout requirements

The current repository does not provide a trustworthy owner value for every existing Workspace: created_by defaults to system and workspace_admin is a membership role, not proof of ownership.

Therefore:
1. Inventory all existing Workspaces and active memberships before designing a backfill.
2. Establish an explicit, reviewable owner mapping for every existing Workspace.
3. Do not infer ownership from membership ordering, earliest created_at, or created_by.
4. If an owner cannot be established, keep that Workspace in a clearly identified migration-pending state and do not silently assign it.
5. Prefer additive, staged migrations: introduce nullable/transition fields, validate and backfill, add constraints only after the data is proven complete, then remove obsolete paths in a later controlled step.
6. Keep Drizzle schema, raw SQL definitions, migration journal, snapshots, generated tenant-table registry, RLS policies, runtime queries, and tests consistent.
7. Do not run production migrations or payment operations as part of a code change.

Every migration must include preflight queries, expected row counts, rollback/recovery strategy, and tests against representative existing data.

## 6. Implementation sequence after owner decisions

1. Resolve the decision register and reconcile product-document conflicts.
2. Produce the final domain model and data migration/backfill plan.
3. Map all affected schema definitions, migration history/snapshots, repositories, tenant-table registry, RLS policies, and generated types.
4. Implement Workspace ownership and lifecycle persistence with safe backfill and constraints.
5. Implement server-side ownership/role authorization and explicit ownership transfer while preserving the last-admin invariant.
6. Implement independent Workspace payment verification and server-enforced service entitlements without mixing the two.
7. Unify login, verification, Workspace selection, and server-side switching; replace the dashboard's demo selector.
8. Implement Brand owner relations and enforce User + Workspace consistency without breaking Brand Intelligence.
9. Add unit, integration, migration, authorization, concurrency, and cross-tenant isolation tests.
10. Run the repository's full CI-relevant checks and inspect the final diff before preparing a PR.

Each step must remain scoped, independently verifiable, and reversible where possible. No change to main is permitted.

## 7. Required acceptance tests

At minimum, the completed implementation must prove:

- One User can own and access multiple Workspaces without shared activation state.
- Paying for Workspace A does not activate Workspace B.
- Expiry, cancellation, refund, or failed renewal for Workspace A does not mutate Workspace B.
- A Workspace cannot become active from client-supplied status or an unverified payment event.
- A Brand has exactly one owner User and one Workspace, and invalid owner/Workspace combinations are rejected.
- Multiple Brands per Workspace behave according to the owner-approved cardinality.
- Workspace roles do not grant platform-wide authority.
- A user cannot read or mutate another Workspace's records through APIs, actions, jobs, cache, RAG/vector, or background processing.
- Login, email verification, and Workspace switching use the same deterministic policy and reject invalid membership/lifecycle state.
- Ownership transfer, owner deactivation, last-admin removal, invitations, and concurrent requests preserve invariants.
- Existing Workspace and Brand Intelligence data survives the migration without silent reassignment or loss.
- All relevant unit/integration tests, type checks, lint, build, migration checks, and CI workflows pass.

## 8. Owner decision register — blocking schema/authorization implementation

| ID | Decision required | Current state |
|---|---|---|
| WOL-01 | Confirm exactly one owner User per Workspace, distinct from workspace_admin | Proposed; not yet confirmed in this contract |
| WOL-02 | Must the owner also hold workspace_admin, or is ownership an independent authority? | Open |
| WOL-03 | What transfer flow is required (current owner approval, recipient acceptance, platform recovery)? | Open |
| WOL-04 | What happens when an owner deactivates or loses access while the Workspace remains paid? | Open |
| WOL-05 | What happens when the final workspace_admin leaves but the owner is still active? | Open |
| WOL-06 | Is Workspace activation a separate base subscription in addition to service SKU entitlements? | Open |
| WOL-07 | Which lifecycle states, grace period, suspension, closure, and data-retention rules are required? | Open |
| WOL-08 | What is the default Workspace selection policy? | Open |
| WOL-09 | Is a Brand owner necessarily the Workspace owner, or may another authorized User own a Brand within the Workspace? | Open |
| WOL-10 | How many Brands may one Workspace contain? | Open |
| WOL-11 | What is the authoritative owner mapping for existing Workspaces? | Open; current created_by is not reliable |
| WOL-12 | Confirm the platform-admin DB remains the sole source of platform-wide privileges and define its runtime authorization bridge | Architecture constraint exists; runtime bridge needs verification |
| WOL-13 | Who may close a Workspace, and what recovery/export/retention rights remain after closure? | Open |
| WOL-14 | Should existing invitation rules change to support owner transfer and prevent duplicate/concurrent acceptance? | Engineering design required; product behavior partly open |

## 9. Explicit non-goals for this contract draft

- Selecting or integrating a payment provider.
- Running migrations against any live database.
- Changing authentication, authorization, or session code before the owner decisions are resolved.
- Replacing Brand Intelligence or changing its data model by assumption.
- Introducing a new one-Brand-per-Workspace rule.
- Changing the User username/email model.
- Broad UI redesign unrelated to real Workspace selection.
- Merging this branch or changing main.

## 10. Evidence files reviewed

- MVP/README.md
- MVP/architecture_map/project_map.md
- MVP/architecture_map/MVP_map.md
- docs/product/OXENN_MVP_PRODUCT_SPECIFICATION.md
- docs/architecture/OXENN_PRODUCT_ARCHITECTURE.md
- database/schema/organization-table.ts
- database/schema/organization.ts
- database/schema/index.ts
- database/schema/user-profile.ts
- database/schema/users.ts
- src/app/actions/workspace.ts
- src/app/actions/account.ts
- src/app/actions/auth.ts
- src/services/auth/authorization.ts
- src/core/database/tenant-context/index.ts
- src/features/billing/services/subscription-service.ts
- src/features/billing/domain/plans.ts
- src/features/billing/domain/types.ts
- src/app/actions/brand-intelligence.ts
- src/features/ai-intelligence/repositories/index.ts
- src/components/navigation/DashboardTopbar.tsx
- tests/unit/services/workspace/workspace.test.ts
- tests/unit/features/billing/subscription.test.ts
- tests/unit/app/actions/workspace-membership.test.ts

**Verification note:** This is a source-based architecture draft, not proof that every consumer, queue, cache, vector store, external integration, or production database state has been exhaustively validated. Those dependency inventories and live-data preflights are required before implementation migrations.
