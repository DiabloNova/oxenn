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
4. The onboarding flow identifies the user's intended business context (individual brand or agency), but Oxenn has one technical Workspace type. Personal-brand and agency presentation are derived from ownership/creator relationship and Workspace membership, not separate Workspace entity types.
5. In the current release, only the individual brand/business path is being implemented. Agency onboarding and agency team/member workflows are future-phase scope.
6. Website and initial Brand information are collected before the pricing/checkout stage. A Workspace must not be provisioned merely because the user registered, verified email, or submitted an onboarding draft.
7. A Workspace is provisioned only after the required payment has been successfully confirmed by the server.
8. Successful Workspace provisioning creates the Workspace, its first Website, its initial Brand context, the creator's owner/admin membership, and the initial Workspace subscription/entitlements as one coherent, idempotent fulfillment operation.
9. Each Workspace is an independent tenant and commercial boundary. A user may have a different subscription and lifecycle state in each Workspace.
10. The existing Workspace–Website invariant remains: a Workspace has at most one Website identity, including soft-deleted Websites; Website domain identity is immutable. The initial Brand context is associated with that Workspace and Website. Exact Brand cardinality and a direct relational FK must not be invented without a separate decision.
11. Website identity is globally unique across the entire Oxenn platform, not merely unique within one Workspace or user. A user must not register a canonical Website domain already claimed by any other Workspace/user. The uniqueness check must include retained soft-deleted Website identities unless a later explicit domain-release policy is approved.
12. Workspace creation rights are independent of account origin or membership type. A user invited into an agency Workspace remains eligible to create one or more separate Workspaces for themselves by completing the same paid onboarding and checkout process.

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
- Website availability must be checked globally before checkout. The UI check is advisory only; the server must repeat the check when creating/reserving the order and the database must enforce a race-safe global unique constraint on the canonical domain.
- To avoid two users paying for the same domain concurrently, the checkout flow should acquire a durable, expiring domain reservation bound to the order before redirecting to the bank. An active reservation blocks competing orders; failed/expired/cancelled orders release it safely. A successful paid order converts the reservation into the permanent Website claim atomically.
- A durable server-side order/provisioning intent is required so that a payment return, webhook retry, browser close, or delayed fulfillment cannot lose the onboarding data. Browser localStorage may be used as a convenience draft, but it is not the authoritative order record.
- The user must not reach tenant-scoped dashboard features before the Workspace has been successfully provisioned and attached to an authenticated session.

### 2.2 Pricing and payment

- The server, not the browser, determines the selected plan, price, currency, billing interval, taxes/fees if applicable, and any add-ons.
- The user must see a complete itemized quote before confirming: plan/base Workspace creation charge, subscription period/renewal amount, any additional seats or invited-user charges (agency phase only), discounts, taxes/fees, currency, and the final payable total. The user must explicitly accept that exact quote before payment initiation.
- For an agency creator in the future agency phase, each invited guest seat and its selected access role must be included in the quote according to the approved pricing catalog. The creator pays the complete amount; invited guests are never charged separately for seats already purchased by the creator.
- The bank redirect must carry the exact server-calculated payable amount and an order reference. The amount displayed by the Iranian bank gateway must match the accepted Oxenn quote exactly after explicit currency-unit conversion (for example, Rial versus Toman); rounding or unit ambiguity is not acceptable.
- The Iranian payment gateway/provider is not selected by this document. Provider-specific initiation and verification contracts must be researched and approved before implementation.
- The order stores an immutable price/entitlement snapshot. Later catalog changes must not rewrite an already-created order.
- A browser redirect or client-side "success" state is not proof of payment.
- Payment success must be confirmed by a server-to-server verification call to the Iranian bank/payment gateway using the provider's documented verification API and the stored order/authority reference. A browser callback, query parameter, screenshot, client state, or redirect to a success page is never sufficient.
- Verification must check the gateway's authoritative success result, merchant/terminal identity, order/authority reference, exact amount, currency/unit, and transaction uniqueness against the immutable order snapshot. The verified bank transaction reference must be stored with a unique constraint to prevent replay or double fulfillment.
- The callback handler must tolerate duplicate, delayed, forged, and out-of-order callbacks. A callback that does not verify or whose amount differs from the accepted quote must not provision a Workspace; it must enter a controlled exception/reconciliation path.
- Payment events and fulfillment must be idempotent. Repeated callbacks for one payment must not create duplicate Workspaces, Websites, Brands, subscriptions, or membership rows.
- A paid order whose provisioning temporarily fails must remain recoverable (for example, paid/fulfillment-pending) and be retried safely. Do not mark the user as fully provisioned until all required resources are committed.
- If payment fails, expires, or is cancelled, no active Workspace should be created. The user may resume or retry checkout from the retained order/draft according to the payment policy.
- Refund, chargeback, and cancellation behavior must be specified before production payment integration; this document does not silently choose whether those events delete, suspend, or preserve a Workspace.
- The successful payment verification for an agency order must establish that the creator paid both the Workspace/project charge and the full invited-seat charge. No payment collection flow is initiated for invited guests.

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
- Oxenn has one Workspace type; do not introduce separate technical Workspace types for personal brands and agencies. The distinction shown in the product is derived from the user's relationship to a Workspace (for example, a Workspace they created for their brand versus an agency Workspace where they are a member), not from separate Workspace entity types. User category and per-Workspace membership role/permissions must remain separate concepts.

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
4. Before pricing/checkout, the creator may enter the email addresses or usernames of all intended guest members. The complete guest list is fixed as part of this checkout; no guest may be added after successful payment or Workspace provisioning. Any later increase in the guest list requires a separately approved new commercial/order flow and is not supported by this contract.
5. For every invitee, the creator enters a username or email and configures that guest's permissions in a permission table. The table must expose individually configurable actions and dashboard sections, with each permission explicitly enabled or disabled. The server validates every permission key against a centrally defined permission catalog; the browser cannot submit arbitrary permission names or elevate privileges. The selected permission snapshot and any applicable seat-price impact must be shown before checkout. Only the agency creator/manager may add invitees to this pre-payment list.
6. The server normalizes invitee identities, calculates the base Workspace/project charge plus the applicable invited-seat charges, and stores the complete itemized quote, invitee list, and selected role/permission snapshot in the immutable order.
7. The creator explicitly confirms the exact total. After the Iranian bank gateway has verified successful payment for that exact total, the Workspace, Website, Brand, owner membership, subscription, and paid seat entitlements are provisioned.
8. Only after the Workspace is committed and paid entitlements are active may invitation records for the exact pre-payment guest list be created and invitation emails dispatched. Invitation records preserve the role/permission selection made by the creator, subject to server-side validation and later manager-authorized permission changes. The paid guest list and seat count are immutable after payment: there is no post-payment guest addition, seat top-up, or invitation of additional guests to that Workspace.
9. Invitation dispatch should use a durable outbox/retry mechanism. Email delivery failure must not roll back a paid Workspace or cause a second charge; the invitation remains retryable/recoverable.
10. The agency creator pays for the Workspace/project and every guest seat in the finalized pre-payment guest list in one clearly itemized payment (or another explicitly approved payment schedule). Guests are not redirected to a bank gateway and are not charged for the invitation/seat already paid by the creator. No guest seat may be appended after payment.

### 4.2 Invited guest

- The guest registers their own user identity and verifies their own email.
- A valid, unexpired, unrevoked invitation tied to the paid Workspace and invited email is required before membership is granted.
- After successful acceptance and email verification, the guest is routed into the normal authenticated dashboard with the accepted agency Workspace available as their active/selected Workspace. They must not be forced through first-run personal-brand onboarding merely because they have not created a personally owned Workspace.
- The guest must use the same dashboard sidebar information architecture as other members. Under the sidebar section **"My Brand" ("برند من")**, the **"View Brand Information" ("مشاهده اطلاعات برند")** submenu must display the Brand information belonging to the agency Workspace they are currently viewing. It must not display an empty personal-brand state or ask the guest to create a personal Brand as a condition of entering the agency Workspace.
- The **"View Brand Information"** page is read-only for ordinary users, agency creators, and invited guests: it presents the Brand details captured during the onboarding that created that Brand context, but does not offer editing of those details. Changes to those details are not made through this page.
- The sidebar's **"My Brand" ("برند من")** > **"View Brand Information" ("مشاهده اطلاعات برند")** entry must first present the user's accessible brand/agency contexts in separate groups, rather than flattening all Workspaces into one undifferentiated list:
  - **"Your Brands" ("برند شما")**: Workspaces the user created/owns for their own brand context, with the corresponding Brand name beneath each entry.
  - **"Your Agencies" ("آژانس شما")**: agency contexts where the user is a member, with the agency name and the user's membership label (**Manager/مدیر** or **Guest/مهمان**) shown beside it.
- A user who is an ordinary account holder may appear in either or both groups: for example, an ordinary user may be a guest in an agency or may be the creator/manager of an agency. The groups are derived from ownership/creator relationship and membership role, not from inventing separate Workspace entity types.
- Selecting a listed item opens that Workspace's read-only Brand information in its own tenant context. The active Workspace must be explicit, and every query/action remains scoped to the selected Workspace and its current membership permissions.
- The second submenu, **"Create New Brand" ("ساخت برند جدید")**, remains available in the sidebar. Selecting it explicitly starts the onboarding flow again for a new Brand creation request; the user completes the applicable setup, quote, and payment flow before any newly paid Workspace/Brand resources are provisioned. An invited guest may use this path to create a separately owned Workspace/Brand without changing or losing their agency membership. The exact Brand-to-Workspace cardinality must continue to follow the separately recorded owner decision; this menu behavior must not be used to silently bypass payment or tenant boundaries.
- The same two-submenu behavior applies to an individual user or agency creator after their own onboarding: **"View Brand Information"** shows the Brand information submitted during that onboarding and is read-only; **"Create New Brand"** starts a fresh onboarding flow for another Brand creation.
- A guest is not granted a fixed, universally broad permission bundle. The agency manager configures that guest's permissions, including access to dashboard sections and individual operations, when entering the guest's username/email; the manager can subsequently revise those grants. Each grant is stored with the membership/invitation and enforced server-side for every action and data query. UI hiding is not authorization.
- The permission catalog must include granular capabilities such as viewing/editing Brand information, viewing/creating/editing projects, viewing reports, and accessing dashboard sections. Guest invitation is deliberately excluded from the catalog and cannot be granted.
- Project deletion is a non-delegable protected capability: it is never granted to a guest, regardless of manager configuration or submitted client payload. The manager remains the sole role allowed to delete the agency project.
- Guest invitation is not a guest capability and must not appear as an enableable permission. Only the agency manager may define the complete invitee list before checkout. After successful payment, that list and its paid seat count are immutable; guests cannot invite anyone, and the manager cannot append additional guests to that paid Workspace.
- The manager is the single creator/owner authority for the agency Workspace. No guest permission may create a second manager, transfer the manager identity, or delete the agency Workspace/project.
- The dashboard must show the invited Workspace with a clear role/access context. A guest may receive only the granular capabilities explicitly granted by the manager and permitted by the central catalog; manager identity, project deletion, Workspace ownership/transfer, and other non-delegable capabilities can never be granted to a guest.
- Invitation acceptance must be idempotent and must not permit email substitution, token replay, cross-Workspace attachment, or seat-count overrun.
- The creator pays for the applicable guest seats. The guest must never be asked to pay again for the invited Workspace or the seat already purchased by the creator.
- Being an invited member does not consume or remove the guest's ability to create their own independent Workspace. When the guest chooses "Create Workspace", they start the normal individual onboarding, select a unique Website domain, accept the applicable quote, pay through the bank gateway, and receive a separate Workspace under their own ownership. This new Workspace is independent of the agency Workspace and does not alter the guest's agency membership or role.
- If a guest has both invited and personally owned Workspaces, the dashboard must list all accessible Workspaces and support explicit switching. The active Workspace context and permission checks are always membership-specific.

### 4.3 Agency membership and permission administration

- An agency has exactly one manager: the user who created the agency Workspace. This is a structural invariant, not a configurable permission.
- All other agency members are guests. A guest's effective access is the intersection of the central permission catalog, the grants configured by the manager for that guest, the manager's non-delegable restrictions, and the guest's active membership/seat state.
- The manager configures each guest's access through a table when entering the invitee's username/email before checkout. The table supports enabling/disabling individual permissions and dashboard-section access. After payment, the manager may revise permissions for already-paid and already-invited guests, but cannot add another guest or increase the paid seat count.
- Permissions must be explicit, stable machine-readable keys grouped by resource/action (for example `brand.read`, `projects.create`, `projects.update`, `reports.read`, `dashboard.section.analytics.read`, `members.invite`). Dashboard visibility and API/action authorization must derive from the same server-owned permission definitions; separate UI-only access flags are not sufficient.
- The permission catalog is centrally defined and versioned. The client may select only known keys. Unknown, deprecated, or unsupported keys fail closed. Permission changes are validated and audited with actor, target member, changed keys, timestamp, and relevant Workspace identity.
- `projects.delete` is prohibited for every guest and cannot be enabled by the manager. This prohibition must be enforced in the permission service and at the server action/API boundary, not merely by hiding a button.
- There is no `members.invite` permission for guests. Invitation authority belongs exclusively to the manager before checkout, as part of defining the paid guest list. No invitations for additional guests may be created after payment.
- `members.manage_permissions` remains manager-only. Guests cannot manage other members' permissions, and no guest invitation/delegation capability exists.
- A guest must never be able to grant themselves additional permissions, alter the manager's permissions, change the Workspace's manager, or bypass the protected project-deletion restriction.
- Permission evaluation is Workspace-scoped and deny-by-default. A grant in one Workspace must not carry into another Workspace, and stale client/session permission state must be revalidated after changes.
- The manager's authority and the single-manager invariant must survive invitation retries, concurrent invitations, account changes, and session switching. The paid invitee list and seat count are immutable after payment. Any future manager replacement/transfer process requires a separate explicit owner decision and audited workflow.

These are future acceptance requirements only. Existing generic invitation code is not automatically considered compliant with this paid agency-invitation contract.

## 5. Current-release scope boundaries

Included in the current individual-user work:
- registration and email verification;
- mandatory first-run onboarding gate;
- individual brand/business onboarding;
- server-side order/quote and verified payment integration (once the payment provider and commercial rules are approved);
- paid Workspace + Website + Brand + owner membership + subscription provisioning;
- multiple independent Workspaces per user at the data/session/domain level, with safe active-Workspace selection;
- global Website-domain uniqueness validation and race-safe database enforcement;
- regression tests for payment gating, idempotent fulfillment, rollback/retry, and tenant isolation.

Explicitly excluded from this current work:
- agency multi-client workflows;
- agency guest invitation UI and bulk invite;
- invitation email dispatch and acceptance workflow changes;
- agency-specific configurable guest permission UI/catalog and guest seat billing;
- implementation of agency guest dashboard routing and role-specific access UI (the required sidebar/read-only Brand behavior is specified as a future acceptance contract in section 4.2);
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
| Global Website-domain uniqueness | `database/schema/index.ts` defines a unique index on `websites.organization_id` and the `(id, organization_id)` composite key, but no unique index on canonical `websites.domain` across organizations | Not aligned; current schema does not enforce the newly clarified global domain-uniqueness rule |

### 6.2 Confirmed gaps or conflicts

| Priority | Evidence | Gap |
|---|---|---|
| P0 | `GuidedBrandOnboarding.finish` calls `completeBrandOnboardingAction`; that action directly inserts Workspace, Website, Brand and membership | Workspace provisioning is not gated by a verified paid order |
| P0 | `src/app/[locale]/pricing/page.tsx` uses a client-side timeout to simulate provisioning/analytics and redirects to dashboard; it does not call a payment provider or authoritative order/fulfillment API | Pricing screen is not a real checkout/payment flow |
| P0 | The onboarding UI's final button is "Save Brand and create Workspace" and submits directly to the provisioning action | Onboarding currently provisions before the pricing/payment step described by the owner |
| P1 | `completeBrandOnboardingAction` returns the first existing membership as `existing_workspace` instead of allowing an explicitly requested new paid Workspace | An existing membership blocks a legitimate additional Workspace creation |
| P1 | `loginAction` and `completeEmailVerification` select the first membership using `ORDER BY created_at ... LIMIT 1` | No explicit active-Workspace selection for multi-Workspace accounts |
| P1 | `createWorkspaceAction` rejects users with no `session.user.workspaceId`, creates Workspace + Website + membership but no initial Brand and no paid-order check | Additional-Workspace path has a precondition inconsistent with user-only sessions and does not share the full paid onboarding aggregate |
| P0 | `database/schema/index.ts` has no global unique index for `websites.domain`; `createWorkspaceAction` and first-run onboarding normalize input but do not establish a race-safe global claim | Two different users/Workspaces can attempt to claim the same Website domain; application pre-check alone would remain race-prone |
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
2. **Define the commercial catalog and quote.** Decide plan prices, billing interval, seat pricing, discounts, taxes/fees, supported currency and the exact Rial/Toman representation shown to the customer.
3. **Select and research an Iranian payment gateway.** Document its official initiation, callback, verification, reconciliation, idempotency and refund APIs. Do not infer the bank's displayed amount from client input.
4. **Persist onboarding/checkout intent.** Store normalized Website/Brand input, globally unique domain reservation, invitee/role snapshot for the future agency flow, and immutable itemized price snapshot server-side, bound to the authenticated user and idempotency key.
5. **Enforce global Website uniqueness.** Add a Drizzle-generated migration for a canonical-domain unique constraint/index across all Workspaces and users, including retained soft-deleted claims unless a domain-release policy is explicitly approved. Add expiring reservations to serialize concurrent unpaid checkout attempts. Preflight checks improve UX but the database constraint is authoritative.
6. **Refactor provisioning behind verified payment.** Replace direct browser-triggered Workspace creation with one idempotent server fulfillment operation invoked only after authoritative bank verification of the exact order amount.
7. **Preserve atomicity.** Workspace, Website, Brand, owner membership, subscription/entitlements and active-session binding must commit consistently. Use retryable fulfillment for external payment events; do not hold DB transactions open across provider calls.
8. **Enable multiple Workspaces.** Remove the "any existing membership means onboarding already completed" shortcut for an explicit new-workspace purchase. Add safe Workspace selection/switching and stop silently selecting the first membership as the only account context. A guest membership must not prevent the guest from purchasing and creating an independent Workspace.
9. **Align pricing UI.** The current simulated pricing flow must not be mistaken for checkout. Show the complete itemized amount, require explicit confirmation, redirect with the server-calculated amount, and reconcile the bank's verified amount with the stored quote.
10. **Test before production.** Cover duplicate domain attempts by two users, normalization collisions, concurrent checkout reservations, soft-deleted domain claims, failed/cancelled payment, forged/mismatched bank callback amount, duplicate verification, fulfillment retry, guest role enforcement, invited guest dashboard routing, guest's own Workspace creation, independent subscriptions, session switching, cross-tenant access, and fa/en routing/RTL/LTR.
11. **Only in the later agency phase**, implement the manager/guest invariant, manager-only pre-payment invitee selection, permission catalog and manager-controlled permission editor, dashboard-section grants, non-delegable project deletion restriction, immutable paid guest list/seat count, paid seat quote, invitation outbox, guest dashboard access, and invitation acceptance. Guests must never invite other guests, and no guest may be added after payment. Do not implement those in this current individual-user branch.

## 8. Open owner decisions before implementation

- Is the Free plan permitted to create a Workspace despite having no positive payment, or must the plan catalog remove/replace that path?
- Is the selected plan a recurring subscription, a prepaid term, or another billing model for the first release?
- Which currencies and payment provider(s) are in scope for the first market?
- Is the initial Brand cardinality exactly one primary Brand per Workspace, or may a Workspace later hold multiple Brand records while retaining exactly one Website?
- Should a user be able to create additional Workspaces from the dashboard immediately in the individual-user release, or is multi-Workspace creation only a data/session capability until the next product increment?

## 9. Change log and verification boundary

- Branch created from the exact `main` SHA stated above.
- This change adds/updates this architecture and audit document only.
- The document was clarified to require invitation-time role selection; guest dashboard entry without forced personal-brand onboarding; display of the agency Brand under sidebar "My Brand" > "View Brand Information" in read-only mode; the shared "Create New Brand" submenu that starts a fresh onboarding flow; independent Workspace creation by invited users; platform-wide Website-domain uniqueness; and exact Iranian bank-gateway amount/payment verification.
- The agency contract was further clarified: one Workspace entity type; exactly one creator/manager per agency; guest permissions configured individually by the manager through a per-invitee permission table, including dashboard-section access; guests cannot invite other guests; the manager defines the complete paid guest list before checkout; no guest may be added and no seat count may be increased after payment; project deletion is never delegable to a guest; permission administration remains manager-only; and the "My Brand" sidebar groups personally created brand contexts separately from agency memberships while displaying the user's Manager/Guest role.
- The onboarding contract now explicitly states that individual-brand and agency contexts do not create separate technical Workspace types; the sidebar grouping is a presentation of ownership/creator relationship versus agency membership.
- No source code, schema, migration, tests, payment provider, invitation path, database, Neon branch, or production configuration was changed.
- No test suite or CI run was executed because no application code changed.
