# OXENN Paid Onboarding, Workspace Provisioning & Multi-Workspace Contract

**Status:** Architecture decision draft based on product-owner clarification on 2026-12-06  
**Scope:** Individual-user release; agency flow is specified as a future contract only  
**Implementation status:** Documentation and repository audit only. No application code, database schema, migration, payment provider, invitation flow, or production resource was changed.  
**Base:** `main@c294863761fd5d1c49e3783728f88df2a9a24f3b`

> This document supersedes the Workspace-creation timing and onboarding lifecycle statements in section 2 of `WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md` where they say that registration creates a Workspace or that a user can enter the dashboard with a Workspace that has no Website. The existing Website cardinality and tenant-isolation invariants remain in force unless explicitly changed by a later owner decision.

## 1. Product decisions captured

1. A person creates one user account and verifies their email before accessing the authenticated dashboard.
2. A user account may own or participate in multiple independent Workspaces. A Workspace is not globally unique to a user.
3. The first authenticated dashboard entry is gated by mandatory onboarding. An incomplete onboarding does not grant access to the normal dashboard.
4. The first onboarding decision identifies the Workspace/business path: an individual brand/business or an advertising agency.
5. In the current release, only the individual brand/business path is being implemented. Agency onboarding and agency team/member workflows are future-phase scope.
6. Website and initial Brand information are collected before the pricing/checkout stage. A Workspace must not be provisioned merely because the user registered, verified email, or submitted an onboarding draft.
7. A Workspace is provisioned only after the required payment has been successfully confirmed by the server.
8. Successful Workspace provisioning creates the Workspace, its first Website, its initial Brand context, the creator's owner/admin membership, and the initial Workspace subscription/entitlements as one coherent, idempotent fulfillment operation.
9. Each Workspace is an independent tenant and commercial boundary. A user may have a different subscription and lifecycle state in each Workspace.
10. The existing Workspace–Website invariant remains: a Workspace has at most one Website identity, including soft-deleted Websites; Website domain identity is immutable. The initial Brand context is associated with that Workspace and Website. Exact Brand cardinality and a direct relational FK must not be invented without a separate decision.

## 2. Canonical individual-user flow (current release)

```text
Register
  |
  v
Verify email
  |
  v
First authenticated dashboard entry
  |
  v
Mandatory onboarding gate
  |
  v
Select "Individual brand / business"
  |
  v
Collect Website + Brand + market/profile details
  |
  v
Create server-validated checkout/order intent
  |
  v
Show pricing and calculate the payable amount
  |
  v
Payment provider confirms successful payment
  |
  v
Idempotent Workspace fulfillment
  |-- create Workspace
  |-- create the first Website
  |-- create initial Brand context
  |-- create owner/admin membership
  |-- activate subscription and entitlements
  |-- attach/select the new Workspace in the session
  |
  v
Enter the normal dashboard
```

### 2.1 Before payment

- Registration creates the user identity and credentials only.
- Email verification activates the account identity; it does not create or activate a Workspace.
- Onboarding data is a draft until checkout is completed. It must not be treated as an active tenant or as proof of payment.
- The server must validate and normalize the Website and Brand data before creating a payable order.
- A durable server-side order/provisioning intent is required so that a payment return, webhook retry, browser close, or delayed fulfillment cannot lose the onboarding data. Browser localStorage may be used as a convenience draft, but it is not the authoritative order record.
- The user must not reach tenant-scoped dashboard features before the Workspace has been successfully provisioned and attached to an authenticated session.

### 2.2 Pricing and payment

- The server, not the browser, determines the selected plan, price, currency, billing interval, taxes/fees if applicable, and any add-ons.
- The order stores an immutable price/entitlement snapshot. Later catalog changes must not rewrite an already-created order.
- A browser redirect or client-side "success" state is not proof of payment.
- Payment success must be confirmed using the provider's authenticated server-to-server notification or a server-side provider verification call.
- Payment events and fulfillment must be idempotent. Repeated callbacks for one payment must not create duplicate Workspaces, Websites, Brands, subscriptions, or membership rows.
- A paid order whose provisioning temporarily fails must remain recoverable (for example, paid/fulfillment-pending) and be retried safely. Do not mark the user as fully provisioned until all required resources are committed.
- If payment fails, expires, or is cancelled, no active Workspace should be created. The user may resume or retry checkout from the retained order/draft according to the payment policy.
- Refund, chargeback, and cancellation behavior must be specified before production payment integration; this document does not silently choose whether those events delete, suspend, or preserve a Workspace.

### 2.3 Atomic fulfillment boundary

The successful-payment fulfillment operation must guarantee that the following either all commit or none commit:

1. Workspace/organization row;
2. first Website row and normalized identity;
3. initial Brand context and its Website association;
4. creator's `workspace_admin` membership;
5. subscription and entitlement initialization;
6. binding of the new Workspace as the active Workspace for the current authenticated session, or an equivalent safe post-commit selection mechanism.

Payment confirmation itself is external to the PostgreSQL transaction. Therefore, use a durable order/payment state machine and an idempotent fulfillment boundary rather than attempting to keep a database transaction open while calling the payment provider.

A recommended order lifecycle is:

```text
draft -> awaiting_payment -> paid -> fulfillment_pending -> provisioned
                     |             |
                     v             v
                  expired       fulfillment_failed (retryable)
                     |
                     v
                  cancelled

Payment failure/cancellation must never transition to provisioned.
```

Exact state names can be chosen during implementation, but transitions must be explicit, auditable, and guarded against replay or out-of-order provider events.

## 3. Multi-Workspace account contract

### 3.1 Cardinality

- User ↔ Workspace is many-to-many through `organization_members`.
- One user may create multiple Workspaces over time.
- Each Workspace is a separate tenant/data silo, Website owner, Brand context, and subscription boundary.
- A user being a member of Workspace A must not prevent them from creating Workspace B after completing a new onboarding/checkout for B.
- A user's role and permissions are evaluated against the selected Workspace membership; a role in one Workspace must not confer rights in another.
- A Workspace is created by a successful paid provisioning operation, not by the user's registration record.
- The Workspace's business type (individual brand or agency) is a property of the Workspace/order being created, not a permanent global property of the user account. This allows one account to create distinct Workspaces without overwriting account identity.

### 3.2 Active Workspace and sessions

The current session model has one `workspace_id`, which can represent the active Workspace for that session. It must not be used as the user's complete Workspace inventory.

For multi-Workspace support:
- The user must be able to select an accessible Workspace when more than one exists.
- Login must not silently make the oldest membership the only usable Workspace for the account.
- The active Workspace must be validated against a current `organization_members` row and active Workspace state on the server.
- Switching Workspace must update the trusted server session/tenant context and re-check permissions. Client-supplied Workspace IDs are selectors only, never authorization proof.
- Email verification for a user with no provisioned Workspace should create an authenticated user-only session that is routed to mandatory onboarding.
- Existing users with one or more Workspaces should be routed to a valid Workspace selection/continuation flow, not forced into a new first-Workspace onboarding merely because the session is refreshed.

### 3.3 Website and Brand invariants

- Each newly paid Workspace receives exactly one initial Website as part of provisioning.
- A Workspace cannot acquire a second Website, including after soft deletion of the first.
- Website domain and normalized URL remain immutable after creation.
- Brand data created in the onboarding belongs to the new Workspace and must be associated with that Workspace's Website using an explicit, verifiable association.
- Cross-Workspace Website, Page, Brand, crawl, evidence, billing, and session references must fail closed.
- Do not use the legacy `existingMemberships LIMIT 1` behavior as a reason to redirect a user to an unrelated existing Workspace when they are intentionally creating a new paid Workspace.

## 4. Future agency flow (contract only; not current implementation scope)

The agency path is deliberately specified for architectural compatibility but must not be implemented in this current individual-user delivery.

### 4.1 Agency creator

1. The authenticated user completes the same identity and email-verification requirements.
2. In mandatory onboarding, the user selects "Advertising agency".
3. The creator completes the same initial Website and Brand setup stages as an individual user for the Workspace being created.
4. Immediately before pricing/checkout, the creator may enter the email addresses or usernames of intended guest members.
5. The server validates and normalizes invitee identities, calculates the base Workspace price plus the applicable guest/member charges, and stores the complete quote in the order snapshot.
6. After verified successful payment, the Workspace, Website, Brand, owner membership, subscription, and paid seat entitlements are provisioned.
7. Only after the Workspace is committed and paid entitlements are active may invitation records be created and invitation emails dispatched.
8. Invitation dispatch should use a durable outbox/retry mechanism. Email delivery failure must not roll back a paid Workspace or cause a second charge; the invitation remains retryable/recoverable.

### 4.2 Invited guest

- The guest registers their own user identity and verifies their own email.
- A valid, unexpired, unrevoked invitation tied to the paid Workspace and invited email is required before membership is granted.
- After successful acceptance, the guest enters the inviter's Workspace directly, without creating a separate Workspace, repeating owner onboarding, or buying an independent subscription for that invited seat.
- The guest's permissions are the explicitly assigned role/entitlements for that Workspace and must be enforced server-side.
- Invitation acceptance must be idempotent and must not permit email substitution, token replay, cross-Workspace attachment, or seat-count overrun.
- The agency creator pays for the applicable guest seats. Seat capacity and invitation state must be reconciled atomically.

These are future acceptance requirements only. Existing generic invitation code is not automatically considered compliant with this paid agency-invitation contract.

## 5. Current-release scope boundaries

Included in the current individual-user work:
- registration and email verification;
- mandatory first-run onboarding gate;
- individual brand/business onboarding;
- server-side order/quote and verified payment integration (once the payment provider and commercial rules are approved);
- paid Workspace + Website + Brand + owner membership + subscription provisioning;
- multiple independent Workspaces per user at the data/session/domain level, with safe active-Workspace selection;
- regression tests for payment gating, idempotent fulfillment, rollback/retry, and tenant isolation.

Explicitly excluded from this current work:
- agency multi-client workflows;
- agency guest invitation UI and bulk invite;
- invitation email dispatch and acceptance workflow changes;
- agency-specific role/permission matrix and guest seat billing;
- changes to generic invitation behavior merely to anticipate the future agency flow.

Do not remove or refactor existing invitation functionality as part of the individual-user scope. Audit it separately when the agency phase is authorized.

## 6. Repository audit against this contract (main baseline above)

### 6.1 Confirmed aligned behavior

| Area | Evidence | Assessment |
|---|---|---|
| Email verification before authenticated use | `REQUIRE_EMAIL_VERIFICATION = true`; login rejects unverified accounts; verification creates a session only after consuming a valid token | Aligned |
| First-run onboarding gate | `ProtectedRoute` redirects authenticated user-only sessions to `/dashboard/brand/onboarding`; dashboard page independently redirects if Workspace is absent | Aligned |
| User identity without Workspace | `registerAction` inserts user, profile, credentials only; email verification can establish a session with `workspaceId: null` | Aligned with post-verification onboarding |
| Atomic initial tenant setup | `completeBrandOnboardingAction` creates organization, Website, Brand, membership, and session binding in one system-context transaction | Transaction boundary is useful, but it currently runs before verified payment |
| Multiple memberships in data model | `organization_members` has unique `(organization_id, user_id)`, not unique `user_id`; `listWorkspacesAction` queries all memberships | Schema can represent multiple Workspaces |

### 6.2 Confirmed gaps or conflicts

| Priority | Evidence | Gap |
|---|---|---|
| P0 | `GuidedBrandOnboarding.finish` calls `completeBrandOnboardingAction`; that action directly inserts Workspace, Website, Brand and membership | Workspace provisioning is not gated by a verified paid order |
| P0 | `src/app/[locale]/pricing/page.tsx` uses a client-side timeout to simulate provisioning/analytics and redirects to dashboard; it does not call a payment provider or authoritative order/fulfillment API | Pricing screen is not a real checkout/payment flow |
| P0 | The onboarding UI's final button is "Save Brand and create Workspace" and submits directly to the provisioning action | Onboarding currently provisions before the pricing/payment step described by the owner |
| P1 | `completeBrandOnboardingAction` returns the first existing membership as `existing_workspace` instead of allowing an explicitly requested new paid Workspace | An existing membership blocks a legitimate additional Workspace creation |
| P1 | `loginAction` and `completeEmailVerification` select the first membership using `ORDER BY created_at ... LIMIT 1` | No explicit active-Workspace selection for multi-Workspace accounts |
| P1 | `createWorkspaceAction` rejects users with no `session.user.workspaceId`, creates Workspace + Website + membership but no initial Brand and no paid-order check | Additional-Workspace path has a precondition inconsistent with user-only sessions and does not share the full paid onboarding aggregate |
| P1 | `GuidedBrandOnboarding` supports local draft persistence only; no durable server-side order snapshot is created by the inspected flow | Payment redirect/retry cannot safely rely on browser state as the source of truth |
| P1 | The onboarding component has `brand` and `agency` choices, but `next()` explicitly blocks agency; server schema accepts only `organizationType: "brand"` | Agency is visibly deferred, not implemented |
| P2 | `organizationType` is currently hard-coded as `"brand"` in the onboarding server action and stored in Brand properties | Business type should be scoped to each Workspace/order, not treated as a global user attribute |
| P2 | `PLANS` includes a Free plan and pricing UI exposes a zero-price option | Owner must decide whether a zero-price plan is an allowed exception to the rule that a Workspace is created only after required payment |

### 6.3 Important distinction about invitations

`src/app/actions/workspace.ts` already contains generic `inviteUserAction` and `acceptInvitationAction` behavior. This audit did not modify or validate those paths against the future paid-agency contract. Their existence does not mean the requested paid guest-seat flow is implemented. They are outside current individual-user scope.

### 6.4 Existing contract conflict

`docs/architecture/features/WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md` currently says:
- registration creates a Workspace and membership;
- a Workspace without a Website is a valid state;
- the first Website is connected later in My Brand.

Those statements conflict with the product-owner decision recorded here: the user completes onboarding and payment first; the Workspace is then created together with the Website and initial Brand. The existing document's one-Website-per-Workspace, soft-delete uniqueness, immutability, and tenant-isolation rules remain applicable.

This new contract is the proposed lifecycle correction. The older document should be reconciled in a separate focused documentation change after this decision is accepted; do not silently keep two conflicting canonical statements.

## 7. Recommended implementation sequence

1. **Resolve the Free-plan exception.** Decide whether a zero-cost order can provision a Workspace or whether every Workspace requires a non-zero successful payment.
2. **Define the order and payment state machine.** Select provider, supported currencies, billing interval, cancellation/refund/chargeback behavior, and server-side verification mechanism.
3. **Persist onboarding/checkout intent.** Store normalized Website/Brand input and an immutable price snapshot server-side, bound to the authenticated user and idempotency key.
4. **Refactor provisioning behind paid fulfillment.** Replace direct browser-triggered Workspace creation with one idempotent server fulfillment operation invoked only after verified payment.
5. **Preserve atomicity.** Workspace, Website, Brand, owner membership, subscription/entitlements and active-session binding must commit consistently. Use retryable fulfillment for external payment events; do not hold DB transactions open across provider calls.
6. **Enable multiple Workspaces.** Remove the "any existing membership means onboarding already completed" shortcut for an explicit new-workspace purchase. Add safe Workspace selection/switching and stop silently selecting the first membership as the only account context.
7. **Align pricing UI.** The current simulated pricing flow must not be mistaken for checkout. Wire the UI to server-created order intents and provider-confirmed payment.
8. **Test before production.** Cover unverified user, onboarding abandonment, failed/cancelled payment, forged client success, duplicate/out-of-order webhook, fulfillment retry, partial DB failure, second Workspace for same user, independent subscription per Workspace, session switching, cross-tenant access, and fa/en routing/RTL/LTR.
9. **Only in the later agency phase**, design paid guest seats, invitation outbox, acceptance, and role/permission enforcement. Do not implement those in this current branch.

## 8. Open owner decisions before implementation

- Is the Free plan permitted to create a Workspace despite having no positive payment, or must the plan catalog remove/replace that path?
- Is the selected plan a recurring subscription, a prepaid term, or another billing model for the first release?
- Which currencies and payment provider(s) are in scope for the first market?
- Is the initial Brand cardinality exactly one primary Brand per Workspace, or may a Workspace later hold multiple Brand records while retaining exactly one Website?
- Should a user be able to create additional Workspaces from the dashboard immediately in the individual-user release, or is multi-Workspace creation only a data/session capability until the next product increment?

## 9. Change log and verification boundary

- Branch created from the exact `main` SHA stated above.
- This change adds this architecture/audit document only.
- No source code, schema, migration, tests, payment provider, invitation path, database, Neon branch, or production configuration was changed.
- No test suite or CI run was executed because no application code changed.
