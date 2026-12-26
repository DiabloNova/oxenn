# OXENN Paid Onboarding, Workspace Provisioning & Multi-Workspace Contract

**Status:** Architecture decision draft based on product-owner clarification on 2026-12-06  
**Scope:** Individual-user release; agency flow is specified as a future contract only  
**Implementation status:** Partial implementation. Migration `0023_robust_luckman` adds a global unique index for permanent Website-domain claims, including soft-deleted rows, with disposable-PostgreSQL isolation coverage. Durable orders, payment attempts, temporary domain reservations, provider integration, and paid fulfillment remain unimplemented. No production database migration or resource was changed.
**Base:** `main@c294863761fd5d1c49e3783728f88df2a9a24f3b`

> This document supersedes the Workspace-creation timing and onboarding lifecycle statements in section 2 of `WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md` where they say that registration creates a Workspace or that a user can enter the dashboard with a Workspace that has no Website. The existing Website cardinality and tenant-isolation invariants remain in force unless explicitly changed by a later owner decision.

## 1. Product decisions captured

1. A person creates one user account and verifies their email before accessing the authenticated dashboard.
2. A user account may own or participate in multiple independent Workspaces. A Workspace is not globally unique to a user.
3. The first authenticated dashboard entry is gated by mandatory onboarding. An incomplete onboarding does not grant access to the normal dashboard.
4. The onboarding flow identifies the intended per-Workspace business context (individual brand/business or advertising agency), but Oxenn has one technical Workspace entity type. The selected context is persisted as Workspace-level business metadata from the order; it is not inferred from the creator's account category, creator relationship, or membership role, and it does not create separate technical Workspace types.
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
- Before an order can become payable, the server normalizes the Website URL, validates that it is a public HTTP(S) host, checks global canonical-domain availability, and creates the required order-bound domain reservation under the approved reservation contract. Domain ownership proof is not required for onboarding, quote creation, or checkout. DNS TXT ownership verification is a separate SEO capability and may be requested only after the Workspace and its canonical Website have been provisioned; it gates only SEO operations that require proof of Website control or authority. The order must not depend on a DNS ownership challenge.
- Website availability must be checked globally before checkout. The UI check is advisory only; the server must repeat the check when creating/reserving the order and the database must enforce a race-safe global unique constraint on the canonical domain.
- Canonical Website identity must use the existing server-side `normalizeWebsiteUrl` / `normalizeWebsiteDomain` semantics, not a second ad-hoc parser. A bare hostname is treated as HTTPS; explicit schemes must be HTTP(S); WHATWG URL parsing supplies IDNA ASCII conversion; the hostname is lowercased and a trailing DNS root dot is removed. The `domain` uniqueness key ignores scheme, port, path, query, and fragment. The helper removes a leading `www.` from that key whenever the remainder has a registrable domain according to `tldts`; it retains the prefix only when the remainder has no registrable domain (for example, a bare public suffix such as `com` or `co.uk`). Other subdomains remain distinct. `normalized_url` separately preserves the normalized scheme, actual hostname, and parsed port. All onboarding, checkout reservations, Workspace creation, and the database uniqueness key must use the same returned `domain` value. Invalid, credential-bearing, IP, and reserved/local hostnames are rejected by the existing helper. Any future change to these rules is a domain-identity migration, not an isolated UI change.
- Permanent Website claims and temporary reservations must share one database-level arbitration boundary keyed by the canonical `domain`. The implementation must enforce at most one active/quarantined reservation and serialize reservation creation, release, and conversion into a permanent claim (for example, through a lockable domain-identity record or an equivalent PostgreSQL locking strategy). Checking the Website and reservation tables separately without a shared lock is insufficient; the global unique Website constraint remains the final protection against duplicate permanent claims.
- Before payment initiation, checkout must acquire a durable domain reservation bound to the immutable order. The reservation serializes competing unpaid checkouts, but elapsed wall-clock time is not proof that an initiated payment cannot still settle. Do not release a reservation while any payment attempt is in flight or has an ambiguous/unknown provider outcome. Release it only after the order is cancelled or expired and every payment attempt is authoritatively confirmed as non-settled; retain or quarantine the reservation and reconcile whenever provider state is indeterminate. A successful verified payment converts the reservation into the permanent Website claim atomically, subject to the global database uniqueness constraint.
- If a payment settles after its reservation was released, the order must enter `reconciliation_required`; it must not provision directly. Reconciliation must inspect both permanent Website claims and all active or quarantined reservations for the canonical domain.
- If another Workspace has already committed the domain claim, preserve that claim and mark the late-paid order `paid_unfulfillable` for the approved financial resolution path.
- If another order has acquired an active or quarantined reservation after this order's reservation was released, do not displace, expire, or steal it: place the late-paid order in `paid_reservation_conflict` and reconcile the reservation-owning order. A failed or cancelled payment attempt does not release that competing reservation while its order remains valid and retryable; the competing order may start a new attempt under the same immutable order, and the late-paid order remains blocked. A verified payment whose permanent domain claim has not yet committed also remains blocked by the competing reservation. If the competing order is authoritatively confirmed non-settled and can no longer settle, release its reservation; only then may the late-paid order atomically reacquire the domain if no permanent claim or other reservation exists. If the competing order settles and atomically converts its reservation into a permanent Website claim, mark the late-paid order `paid_unfulfillable`. If the competing provider outcome remains unknown, keep the conflict blocked and retain the reservation until authoritative reconciliation.
- Only when no permanent claim and no competing reservation exists may the late-paid order atomically claim the domain and continue through idempotent fulfillment.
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
- Verification must check the gateway's authoritative success result, merchant/terminal identity, order/authority reference, exact amount, currency/unit, and transaction uniqueness against the immutable order snapshot. The verified bank transaction reference must be stored with a unique constraint to prevent replay or double fulfillment. Exactly one verified settlement may be selected atomically as the order's fulfillment settlement. If another distinct payment attempt for the same order later verifies successfully, record it as `surplus_payment_reconciliation`; do not re-enter fulfillment, create another Workspace, change the domain reservation, or grant another entitlement. Route the excess charge through the approved financial reconciliation/refund process.
- The callback handler must tolerate duplicate, delayed, forged, and out-of-order callbacks. A callback that does not verify or whose amount differs from the accepted quote must not provision a Workspace; it must enter a controlled exception/reconciliation path.
- Payment events and fulfillment must be idempotent. Repeated callbacks for one payment must not create duplicate Workspaces, Websites, Brands, subscriptions, or membership rows.
- A paid order whose provisioning temporarily fails must remain recoverable (for example, paid/fulfillment-pending) and be retried safely. Do not mark the user as fully provisioned until all required resources are committed.
- A failed or declined payment attempt is terminal only for that attempt; it does not automatically make an otherwise valid order terminal or release its domain reservation. A retry within the order validity window creates a new payment-attempt record with a new provider reference/idempotency key while reusing the same immutable order, quote, and reservation.
- Selecting a zero-price/Free plan is not proof of a successful payment and must never be represented as a bank-confirmed `paid` order. Until the owner explicitly approves a no-charge provisioning policy, a zero-value plan must not create a new Workspace. If such a policy is approved later, it must use a distinct server-validated zero-value settlement state and the same idempotent fulfillment boundary; a client-supplied zero amount or simulated success is insufficient.
- An order may be cancelled or expired, and its reservation released, only after no payment attempt can still settle and the provider has authoritatively confirmed the attempts as non-settled. If a later server-verified settlement is nevertheless reported after release, move the order to `reconciliation_required` and inspect both permanent Website claims and active/quarantined reservations before attempting any claim. If another Workspace has permanently claimed the domain, mark the late-paid order `paid_unfulfillable`; if another order has an active or quarantined reservation, move it to `paid_reservation_conflict` and never displace that reservation. Reacquire the domain and continue idempotent fulfillment only after the competing reservation is authoritatively released and no permanent claim or other reservation remains. If the competing order's fulfillment atomically converts its reservation into a permanent Website claim, preserve that claim and mark the late-paid order `paid_unfulfillable`; a verified settlement without a committed claim remains blocked while that reservation is in force. If its outcome is unknown, keep the conflict blocked until reconciliation. Never create a conflicting domain claim or duplicate provisioning.
- Refund, chargeback, and cancellation behavior must be specified before production payment integration; this document does not silently choose whether those events delete, suspend, or preserve a Workspace.
- The successful payment verification for an agency order must establish that the creator paid the Workspace setup charge and the full invited-seat charge. No payment collection flow is initiated for invited guests.

### 2.3 Atomic fulfillment boundary

The successful-payment fulfillment operation must guarantee that the following either all commit or none commit:

1. Workspace/organization row;
2. first Website row and normalized identity;
3. initial Brand context and its Website association;
4. creator's `workspace_admin` membership;
5. subscription and entitlement initialization;
6. binding of the new Workspace as the active Workspace for the current authenticated session, or an equivalent safe post-commit selection mechanism.

Payment confirmation itself is external to the PostgreSQL transaction. Therefore, use a durable order/payment state machine and an idempotent fulfillment boundary rather than attempting to keep a database transaction open while calling the payment provider.

A recommended model separates the order lifecycle from individual payment attempts. A failed payment attempt does not consume or mutate the immutable order; a new attempt may be created against the same order while that order remains valid.

```text
Payment-attempt lifecycle (independent of the order):

created -> awaiting_provider_result -> succeeded
                         |             |
                         |             +-> verified against the immutable order
                         +-> failed / cancelled (terminal for this attempt only)
                         +-> outcome_unknown -> reconciliation_required

A server-verified late success reported for an attempt previously treated as
non-settled is a compensating event: route the same order to
`reconciliation_required`; do not silently create a replacement order or attempt.

Order and fulfillment lifecycle:

draft -> awaiting_payment -> paid -> fulfillment_pending -> provisioned
              |                 |              |
              |                 |              +-> fulfillment_failed (retryable)
              |                 |                       |
              |                 |                       +-> fulfillment_pending
              |                 |
              |                 +-> paid_unfulfillable -> payment_reconciliation
              |
              +-> reconciliation_required
              +-> expired / cancelled (only after every attempt is authoritatively
                  non-settled and no attempt can still settle)

expired / cancelled -- late server-verified settlement --> reconciliation_required

reconciliation_required:
  |-- settled; this same order still owns its valid reservation; atomically convert it to the permanent claim --> paid
  |-- settled; domain has no claim or reservation; atomic claim succeeds --> paid
  |-- settled; another Workspace owns the permanent domain claim ----------> paid_unfulfillable
  |-- settled; another order has an active/quarantined reservation --------> paid_reservation_conflict
  |-- not settled; this order remains valid --------------------------------> awaiting_payment
  +-- not settled; this order is closed ------------------------------------> expired / cancelled

paid_reservation_conflict:
  |-- competing order remains valid/retryable after a failed/cancelled attempt --> remain blocked; preserve reservation for same-order retry
  |-- competing payment is verified but its permanent domain claim is not committed --> remain blocked; preserve reservation
  |-- competing order can no longer settle; reservation is authoritatively released; domain remains free; atomic claim succeeds --> paid
  |-- competing order atomically commits the permanent domain claim -----------> paid_unfulfillable
  +-- competing provider outcome remains unknown ------------------------------> remain blocked; preserve reservation

An order may reach expired or cancelled only when no payment attempt can still settle.
A failed/cancelled attempt is recorded on that attempt; retrying creates a new attempt
under the same still-valid order. Unknown provider outcomes block reservation release.
A late verified settlement re-enters reconciliation even after an order was treated as
non-settled. A live or quarantined competing reservation is not the same as a permanent
Website claim: it blocks, but is never preempted by, late-payment recovery. The paid order
waits in `paid_reservation_conflict` until the competing attempt is authoritatively
resolved. Only an atomic claim made when no permanent claim or competing reservation
exists permits fulfillment. No failure, cancellation, reconciliation, or reservation
conflict path may transition directly to `provisioned`. `paid_unfulfillable` never
reclaims a domain and remains subject to the approved financial reconciliation path.
```

After one attempt has been selected as the order's settlement, a later successful settlement from a different attempt must be recorded as `surplus_payment_reconciliation` against the already-settled order. It must not move a `provisioned` order back into fulfillment or alter its permanent domain claim. The first selected settlement remains the only fulfillment authority; the additional charge is a separate financial exception.

Exact state names may be refined during implementation, but order, payment-attempt, domain-reservation, and fulfillment transitions must be explicit, auditable, idempotent, and guarded against replay or out-of-order provider events. The state machine must not infer payment failure from a browser timeout or reservation TTL.

## 3. Multi-Workspace account contract

### 3.1 Cardinality

- User ↔ Workspace is many-to-many through `organization_members`.
- One user may create multiple Workspaces over time.
- Each Workspace is a separate tenant/data silo, Website owner, Brand context, and subscription boundary.
- A user being a member of Workspace A must not prevent them from creating Workspace B after completing a new onboarding/checkout for B.
- A user's role and permissions are evaluated against the selected Workspace membership; a role in one Workspace must not confer rights in another.
- A Workspace is created by a successful paid provisioning operation, not by the user's registration record.
- The Workspace's persisted business context (`individual_brand` or `agency`) is copied from the immutable paid order snapshot during atomic fulfillment and is not inferred later from the creator's membership role.
- Oxenn has one technical Workspace type; do not introduce separate technical Workspace types for personal brands and agencies. Each Workspace must persist an immutable business context (`individual_brand` or `agency`) from the accepted onboarding/order snapshot. Product grouping is determined only by that per-Workspace context; creator status and membership role are independent attributes and must not determine the group. The user's membership role and permissions remain scoped to that Workspace and are evaluated separately.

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
4. Before pricing/checkout, the creator must provide a normalized email address for every intended guest. The email address is the sole invitation identity; a username alone is not sufficient. The complete email-based guest list is frozen into the checkout and cannot be expanded after successful payment or Workspace provisioning.
   - The paid-agency invitation flow must not resolve arbitrary usernames or expose whether a supplied username belongs to an existing, active, or email-verified account. Do not return different validation outcomes based on those account states, and do not look up or disclose a recipient's verified email from a username input.
   - The normalized email is stored as the immutable invitation target. It may refer to a person who has not registered yet; that person must later register/verify and accept using the same email. For an existing account, bind membership only after the authenticated account proves ownership of that same verified email. No email substitution is allowed during acceptance.
5. For every invitee, the creator configures that guest's permissions in a permission table. The table must expose individually configurable actions and dashboard sections, with each permission explicitly enabled or disabled. The server validates every permission key against a centrally defined permission catalog; the browser cannot submit arbitrary permission names or elevate privileges. The selected permission snapshot and any applicable seat-price impact must be shown before checkout. Only the agency creator/manager may add invitees to this pre-payment list.
6. The server validates and freezes each invitee's normalized email target, calculates the base Workspace setup charge plus the applicable invited-seat charges, and stores the complete itemized quote, email target, and selected role/permission snapshot in the immutable order. It does not resolve or reveal the recipient's account status at this stage; account binding occurs only after the recipient authenticates and proves ownership of the same verified email during invitation acceptance.
7. The creator explicitly confirms the exact total. After the Iranian bank gateway has verified successful payment for that exact total, the Workspace, Website, Brand, owner membership, subscription, and paid seat entitlements are provisioned.
8. Only after the Workspace is committed and paid entitlements are active may invitation records for the exact pre-payment guest list be created and invitation emails dispatched. Invitation records preserve the role/permission selection made by the creator, subject to server-side validation and later manager-authorized permission changes. The paid guest list and seat count are immutable after payment: there is no post-payment guest addition, seat top-up, or invitation of additional guests to that Workspace.
9. Invitation dispatch should use a durable outbox/retry mechanism. Email delivery failure must not roll back a paid Workspace or cause a second charge; the invitation remains retryable/recoverable.
10. The agency creator pays the Workspace setup charge and every guest seat in the finalized pre-payment guest list in one clearly itemized payment (or another explicitly approved payment schedule). Guests are not redirected to a bank gateway and are not charged for the invitation/seat already paid by the creator. No guest seat may be appended after payment.

### 4.2 Invited guest

- The guest registers their own user identity and verifies their own email.
- A valid, unexpired, unrevoked invitation tied to the paid Workspace and invited email is required before membership is granted.
- After successful acceptance and email verification, the guest is routed into the normal authenticated dashboard with the accepted agency Workspace available as their active/selected Workspace. They must not be forced through first-run personal-brand onboarding merely because they have not created a personally owned Workspace.
- The guest must use the same dashboard sidebar information architecture as other members. Under the sidebar section **"My Brand" ("برند من")**, the **"View Brand Information" ("مشاهده اطلاعات برند")** submenu must display the Brand information belonging to the agency Workspace they are currently viewing. It must not display an empty personal-brand state or ask the guest to create a personal Brand as a condition of entering the agency Workspace.
- The **"View Brand Information"** page is read-only for ordinary users, agency creators, and invited guests: it presents the Brand details captured during the onboarding that created that Brand context, but does not offer editing of those details. Changes to those details are not made through this page.
- The sidebar's **"My Brand" ("برند من")** > **"View Brand Information" ("مشاهده اطلاعات برند")** entry must first present the user's accessible brand/agency contexts in separate groups, rather than flattening all Workspaces into one undifferentiated list. Grouping must use the persisted per-Workspace business context captured in the paid order and stored with the Workspace; creator status or membership role alone is insufficient because one user may create both an individual-brand Workspace and an agency Workspace.
  - **"Your Brands" ("برند شما")**: accessible Workspaces whose persisted business context is `individual_brand`, with the corresponding Brand name beneath each entry.
  - **"Your Agencies" ("آژانس شما")**: accessible Workspaces whose persisted business context is `agency`, with the agency name and the user's membership label (**Manager/مدیر** or **Guest/مهمان**) shown beside each entry.
- A user may appear in either or both groups, including as manager of both a personal-brand Workspace and an agency Workspace. The grouping is determined by each Workspace's persisted business context; the member label is determined separately by the user's membership role. Oxenn still has one technical Workspace entity type.
- Selecting a listed item opens that Workspace's read-only Brand information in its own tenant context. The active Workspace must be explicit, and every query/action remains scoped to the selected Workspace and its current membership permissions.
- The second submenu, **"Create New Brand" ("ساخت برند جدید")**, remains available in the sidebar. Selecting it explicitly starts the onboarding flow again for a new Brand creation request; the user completes the applicable setup, quote, and payment flow before any newly paid Workspace/Brand resources are provisioned. An invited guest may use this path to create a separately owned Workspace/Brand without changing or losing their agency membership. The exact Brand-to-Workspace cardinality must continue to follow the separately recorded owner decision; this menu behavior must not be used to silently bypass payment or tenant boundaries.
- The same two-submenu behavior applies to an individual user or agency creator after their own onboarding: **"View Brand Information"** shows the Brand information submitted during that onboarding and is read-only; **"Create New Brand"** starts a fresh onboarding flow for another Brand creation.
- A guest is not granted a fixed, universally broad permission bundle. The agency manager configures that guest's permissions, including access to dashboard sections and individual operations, when entering the guest's normalized email address; the manager can subsequently revise those grants. Each grant is stored with the membership/invitation and enforced server-side for every action and data query. UI hiding is not authorization.
- The permission catalog must use only real, owner-approved Oxenn resources. Examples include `workspace.read`, `brand.read`, `website.read`, `pages.read`, `reports.read`, and `dashboard.section.analytics.read`; additional write capabilities may be introduced only when they map to an existing canonical resource and an explicitly supported server operation. The read-only **"View Brand Information"** surface grants `brand.read` only and must remain read-only. No permission may target a separate or unmodeled Project resource. Guest invitation is deliberately excluded from the catalog and cannot be granted.
- The protected operation previously described informally as "project deletion" must be represented, if/when Workspace removal is approved and implemented, as a Workspace-level operation (for example, `workspace.delete`), not as a Project resource. It is manager-only and non-delegable: it is never granted to a guest and cannot be enabled by a submitted client payload. This document does not assert that a Workspace deletion action currently exists.
- Guest invitation is not a guest capability and must not appear as an enableable permission. Only the agency manager may define the complete invitee list before checkout. After successful payment, that list and its paid seat count are immutable; guests cannot invite anyone, and the manager cannot append additional guests to that paid Workspace.
- The manager is the single creator/owner authority for the agency Workspace. No guest permission may create a second manager, transfer the manager identity, or delete/deactivate the agency Workspace.
- The dashboard must show the invited Workspace with a clear role/access context. A guest may receive only the granular capabilities explicitly granted by the manager and permitted by the central catalog; manager identity, Workspace deletion, Workspace ownership/transfer, and other non-delegable capabilities can never be granted to a guest.
- Invitation acceptance must be idempotent and must not permit email substitution, token replay, cross-Workspace attachment, or seat-count overrun.
- The creator pays for the applicable guest seats. The guest must never be asked to pay again for the invited Workspace or the seat already purchased by the creator.
- Being an invited member does not consume or remove the guest's ability to create their own independent Workspace. When the guest chooses "Create Workspace", they start the normal individual onboarding, select a unique Website domain, accept the applicable quote, pay through the bank gateway, and receive a separate Workspace under their own ownership. This new Workspace is independent of the agency Workspace and does not alter the guest's agency membership or role.
- If a guest has both invited and personally owned Workspaces, the dashboard must list all accessible Workspaces and support explicit switching. The active Workspace context and permission checks are always membership-specific.

### 4.3 Agency membership and permission administration

- An agency has exactly one manager: the user who created the agency Workspace. This is a structural invariant, not a configurable permission.
- All other agency members are guests. A guest's effective access is the intersection of the central permission catalog, the grants configured by the manager for that guest, the manager's non-delegable restrictions, and the guest's active membership/seat state.
- The manager configures each guest's access through a table when entering the invitee's normalized email address before checkout. The table supports enabling/disabling individual permissions and dashboard-section access. After payment, the manager may revise permissions for already-paid and already-invited guests, but cannot add another guest or increase the paid seat count.
- Permissions must be explicit, stable machine-readable keys grouped by real canonical resource/action (for example `workspace.read`, `brand.read`, `website.read`, `pages.read`, `reports.read`, `dashboard.section.analytics.read`). No permission key may target a separate or unmodeled Project resource. Dashboard visibility and API/action authorization must derive from the same server-owned permission definitions; separate UI-only access flags are not sufficient.
- The permission catalog is centrally defined and versioned. The client may select only known keys. Unknown, deprecated, or unsupported keys fail closed. Permission changes are validated and audited with actor, target member, changed keys, timestamp, and relevant Workspace identity.
- Workspace removal/deactivation, if implemented, is represented by a Workspace-level protected operation and remains manager-only; no guest grant or client payload may authorize it. Enforce the restriction in the permission service and server action/API boundary, not merely by hiding a control.
- There is no `members.invite` permission for guests. Invitation authority belongs exclusively to the manager before checkout, as part of defining the paid guest list. No invitations for additional guests may be created after payment.
- `members.manage_permissions` remains manager-only. Guests cannot manage other members' permissions, and no guest invitation/delegation capability exists.
- A guest must never be able to grant themselves additional permissions, alter the manager's permissions, change the Workspace's manager, or bypass the protected Workspace-removal restriction.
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
| Multiple memberships in data model | `organization_members` has unique `(organization_id, user_id)`, not unique `user_id`; `listWorkspacesAction` queries all memberships | Schema can represent multiple Workspaces |

### 6.2 Confirmed gaps or conflicts

| Priority | Evidence | Gap |
|---|---|---|
| P0 | `GuidedBrandOnboarding.finish` calls `completeBrandOnboardingAction`, which creates the organization, Website, Brand, membership, and session binding atomically before verified payment | The provisioning transaction is correctly atomic internally, but its current invocation occurs before authoritative payment verification |
| P0 | `src/app/[locale]/pricing/page.tsx` uses a client-side timeout to simulate provisioning/analytics and redirects to dashboard; it does not call a payment provider or authoritative order/fulfillment API | Pricing screen is not a real checkout/payment flow |
| P0 | The onboarding UI's final button is "Save Brand and create Workspace" and submits directly to the provisioning action | Onboarding currently provisions before the pricing/payment step described by the owner |
| P1 | `completeBrandOnboardingAction` returns the first existing membership as `existing_workspace` instead of allowing an explicitly requested new paid Workspace | An existing membership blocks a legitimate additional Workspace creation |
| P1 | `loginAction` and `completeEmailVerification` select the first membership using `ORDER BY created_at ... LIMIT 1` | No explicit active-Workspace selection for multi-Workspace accounts |
| P1 | `createWorkspaceAction` rejects users with no `session.user.workspaceId`, creates Workspace + Website + membership but no initial Brand and no paid-order check | Additional-Workspace path has a precondition inconsistent with user-only sessions and does not share the full paid onboarding aggregate |
| P0 | Migration `0023_robust_luckman` and `database/schema/index.ts` now enforce a global unique index on `websites.domain`, including soft-deleted rows; no durable order-bound reservation or shared database arbitration boundary across temporary reservations and permanent claims exists yet | Permanent Website claims are protected against cross-Workspace duplicates; concurrent reservation-versus-claim arbitration remains unimplemented |
| P1 | `GuidedBrandOnboarding` supports local draft persistence only; no durable server-side order snapshot is created by the inspected flow | Payment redirect/retry cannot safely rely on browser state as the source of truth |
| P1 | The onboarding component has `brand` and `agency` choices, but `next()` explicitly blocks agency; server schema accepts only `organizationType: "brand"` | Agency is visibly deferred, not implemented |
| P2 | `organizationType` is hard-coded as `brand` in the onboarding server action and stored in Brand properties; no canonical per-Workspace business-context metadata is persisted | Individual-brand versus agency grouping must use explicit order/Workspace context, not infer it from Brand properties, creator status, or membership role |
| P2 | `PLANS` includes a Free plan and pricing UI exposes a zero-price option | Owner must decide whether a zero-price plan is an allowed exception to the rule that a Workspace is created only after required payment |

### 6.3 Important distinction about invitations

`src/app/actions/workspace.ts` currently accepts an email for `inviteUserAction`, stores the invitation email, and requires the accepting authenticated account email to match it. `user_profiles.username` is uniquely indexed case-insensitively, but that does not make username lookup appropriate as a paid-agency invitation oracle. The paid-agency contract therefore requires an email address as the immutable invitation identity and does not resolve username-only targets or disclose account existence/verification state. The current generic invitation path remains email-based and compares the accepting authenticated account's email with the invitation email. This audit does not modify or validate generic invitations against the future paid-agency contract. Their existence does not mean the paid guest-seat flow is implemented. They remain outside current individual-user scope.

### 6.4 Reconciliation with the canonical Workspace–Website contract

`docs/architecture/features/WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md` is reconciled in this PR with the paid-onboarding lifecycle recorded here:
- registration and email verification create the user identity only;
- new customer Workspaces are provisioned only after authoritative payment verification;
- the first Website and initial Brand context are created in the same idempotent fulfillment boundary as the Workspace;
- the existing one-Website-per-Workspace, soft-delete uniqueness, Website immutability, Brand relationship caution, and tenant-isolation invariants remain in force.

The paid-onboarding contract controls payment timing and provisioning lifecycle. The Workspace–Website contract remains the canonical source for Website ownership/cardinality, immutability, tenant isolation, and the technical distinction between existing per-Workspace uniqueness and the still-required global canonical-hostname uniqueness. These two documents must be kept synchronized; neither may imply that a new paid onboarding can create an empty Workspace or that a per-Workspace index provides global domain uniqueness.

## 7. Recommended implementation sequence

1. **Resolve the Free-plan exception.** Decide whether a zero-cost order can provision a Workspace or whether every Workspace requires a non-zero successful payment.
2. **Define the commercial catalog and quote.** Decide plan prices, billing interval, seat pricing, discounts, taxes/fees, supported currency and the exact Rial/Toman representation shown to the customer.
3. **Select and research an Iranian payment gateway.** Document its official initiation, callback, verification, reconciliation, idempotency and refund APIs. Do not infer the bank's displayed amount from client input.
4. **Persist onboarding/checkout intent.** Store normalized Website/Brand input, per-Workspace business context, globally unique domain reservation, and immutable itemized price snapshot server-side, bound to the authenticated user and idempotency key. In the later agency phase, also persist each invitee's immutable normalized email target, role, permission snapshot, and seat count; bind the target to a user ID only when the authenticated invitee proves ownership of that same verified email during acceptance.
5. **Complete global Website uniqueness and design safe reservation arbitration.** Permanent canonical-domain claims are now protected by the Drizzle-generated, non-partial unique index `idx_websites_domain` in migration `0023_robust_luckman`, including retained soft-deleted Website rows. Before applying this migration to any operational database, perform a read-only, cross-tenant collision inventory and rehearse the migration against a disposable PostgreSQL copy; do not bypass or auto-resolve existing collisions. Temporary order-bound reservations are still unimplemented. Design reservations and permanent claims around one PostgreSQL arbitration boundary so active/quarantined reservations cannot race with a new reservation or a permanent claim. Reservation release must wait until every payment attempt is authoritatively non-settled; a TTL alone is insufficient. Late verified payment must distinguish a live reservation (`paid_reservation_conflict`) from a permanent conflicting claim (`paid_unfulfillable`). Preflight checks improve UX but database constraints and transaction locking are authoritative.
6. **Refactor provisioning behind verified payment.** Replace direct browser-triggered Workspace creation with one idempotent server fulfillment operation invoked only after authoritative bank verification of the exact order amount.
7. **Preserve atomicity.** Workspace, Website, Brand, owner membership, subscription/entitlements and active-session binding must commit consistently. Use retryable fulfillment for external payment events; do not hold DB transactions open across provider calls.
8. **Enable multiple Workspaces.** Remove the "any existing membership means onboarding already completed" shortcut for an explicit new-workspace purchase. Add safe Workspace selection/switching and stop silently selecting the first membership as the only account context. A guest membership must not prevent the guest from purchasing and creating an independent Workspace.
9. **Align pricing UI.** The current simulated pricing flow must not be mistaken for checkout. Show the complete itemized amount, require explicit confirmation, redirect with the server-calculated amount, and reconcile the bank's verified amount with the stored quote.
10. **Test before production.** Cover duplicate domain attempts by two users, helper-defined normalization collisions, concurrent reservation creation and reservation-to-claim conversion, reservation expiry while a payment is pending, delayed success after a domain is permanently claimed elsewhere, delayed success while a competing active/quarantined reservation exists, both competing-order outcomes (authoritative non-settlement versus successful settlement), `paid_reservation_conflict` reconciliation, paid-but-unfulfillable reconciliation, soft-deleted domain claims, failed/cancelled payment attempts, forged/mismatched bank callback amount, duplicate verification, fulfillment retry, guest role enforcement, invited guest dashboard routing, guest's own Workspace creation, independent subscriptions, session switching, cross-tenant access, per-Workspace business-context grouping, and fa/en routing/RTL/LTR.
11. **Only in the later agency phase**, implement the manager/guest invariant, manager-only pre-payment invitee selection using mandatory normalized email addresses, verified-email acceptance without email substitution, and non-enumerating invitation responses; then implement the permission catalog and manager-controlled permission editor, dashboard-section grants, manager-only Workspace-removal restriction (not a Project operation), immutable paid guest list/seat count, paid seat quote, invitation outbox, guest dashboard access, and invitation acceptance. Username-only invitation lookup is deliberately excluded unless a separate privacy-preserving design is approved. Guests must never invite other guests, and no guest may be added after payment. Do not implement those in this current individual-user branch.

## 8. Open owner decisions before implementation

- Is the Free plan permitted to create a Workspace despite having no positive payment, or must the plan catalog remove/replace that path? Until this is explicitly decided, zero-value selections must not provision a new Workspace; any approved free provisioning requires a distinct server-validated no-charge settlement state, not a simulated or bank-confirmed payment.
- Should agency invitations ever support username-only targets? The current contract requires an email identity to avoid exposing account existence or email-verification state; any username-only alternative requires a separate non-enumerating design and explicit approval.
- Is the selected plan a recurring subscription, a prepaid term, or another billing model for the first release?
- Which currencies and payment provider(s) are in scope for the first market?
- Is the initial Brand cardinality exactly one primary Brand per Workspace, or may a Workspace later hold multiple Brand records while retaining exactly one Website?
- Should a user be able to create additional Workspaces from the dashboard immediately in the individual-user release, or is multi-Workspace creation only a data/session capability until the next product increment?

## 9. Change log and verification boundary

- Branch created from the exact `main` SHA stated above.
- This change updates the architecture and audit document plus its generated navigation/search metadata only.
- The document was clarified to require invitation-time role selection; guest dashboard entry without forced personal-brand onboarding; display of the agency Brand under sidebar "My Brand" > "View Brand Information" in read-only mode; the shared "Create New Brand" submenu that starts a fresh onboarding flow; independent Workspace creation by invited users; platform-wide Website-domain uniqueness; and exact Iranian bank-gateway amount/payment verification.
- The agency contract was further clarified: one Workspace entity type; exactly one creator/manager per agency; guest permissions configured individually by the manager through a per-invitee permission table, including dashboard-section access; guests cannot invite other guests; the manager defines the complete paid guest list before checkout; no guest may be added and no seat count may be increased after payment; Workspace removal is a manager-only protected operation and no Project entity or permission is introduced; permission administration remains manager-only; and the "My Brand" sidebar groups contexts by persisted per-Workspace business context while displaying the user's Manager/Guest role separately.
- The onboarding contract now explicitly states that individual-brand and agency contexts do not create separate technical Workspace types; sidebar grouping uses persisted per-Workspace business context, with membership role displayed separately.
- Review remediation (2026-12-07): removed unsupported Project-domain permissions and charge terminology in favor of canonical Workspace and existing resource terminology; made Workspace removal manager-only and non-delegable; replaced username-only paid-agency invitation resolution with mandatory email-based identity and non-enumerating handling; made sidebar grouping depend on persisted per-Workspace business context; completed payment-attempt/order/fulfillment recovery transitions; and added a distinct `paid_reservation_conflict` path so a late-paid order never displaces another order's live or quarantined reservation. Canonical-domain normalization now references the current shared `normalizeWebsiteUrl` helper and requires one database arbitration boundary for reservations and permanent claims.
- The 2026-12-07 review-remediation pass itself changed documentation only; it did not change application source code, schema, migration, tests, payment provider, invitation path, database, Neon branch, or production configuration. The separate 2026-12-09 implementation update below records the subsequently added schema, migration, and isolation-test changes.
- This pull request changes architecture documentation and its generated search/navigation index only; application tests validate the unchanged codebase but do not establish that the described future payment or agency workflows are implemented.


## 10. Implementation update (2026-12-09)

- Added Drizzle migration `0023_robust_luckman` with `idx_websites_domain`, a non-partial unique index over the canonical `websites.domain` key. The index deliberately includes soft-deleted Website rows so deletion does not release a domain claim.
- Added disposable-PostgreSQL isolation assertions proving that another Workspace cannot claim a domain held by either an active or soft-deleted Website.
- This migration protects permanent claims only. It does not claim to implement order-bound reservations, payment reconciliation, or reservation-to-Website claim conversion. Those require the durable order/payment model and a shared arbitration design described above.
- The migration was generated and validated in the repository branch; it has not been applied to any production or operational database.


> The owner-approved SEO domain-verification handoff and security boundary are defined in the section below.


## Owner-approved SEO domain verification handoff (2026-12-23)

**Status:** Owner-approved product and implementation decision, 2026-12-23  
**Scope:** Guided Brand Onboarding and the SEO section  
**Authority:** Stele KNOW-290, KNOW-293, KNOW-296; DOC-138 owner-decision addendum

## 1. Decision and precedence

Domain ownership verification is not part of Onboarding. DNS/TXT proof must not block Website submission, Brand identification, market selection, initial analysis, pricing, Quote creation, Checkout, or Workspace provisioning.

The capability is relocated to the SEO section. It may be required only by SEO operations whose approved contract needs proof of Website control or authority. It does not gate AEO, GEO, general Workspace access, or onboarding.

This handoff supersedes any conflicting first-run or pre-payment DNS ownership requirement in older architecture text, including the DNS ownership challenge section of `WORKSPACE_WEBSITE_DOMAIN_CONTRACT.md` and the former pre-pay proof requirement in paid-onboarding wording. The older document remains unchanged in this PR because PR #218 is concurrently modifying that same file; its final in-file cleanup must be reconciled after PR #218 merges.

## 2. Controls that remain in Onboarding and Checkout

Removing ownership proof does not remove domain-integrity controls. The following remain mandatory where applicable:

- Canonical HTTP(S) URL validation and normalization.
- Public-host validation and SSRF protections for all server-side fetches.
- Global canonical-domain uniqueness and non-disclosing availability checks.
- Order-bound domain reservation and conflict handling under the approved reservation contract.
- Server-to-server payment verification and fulfillment idempotency.

A domain reservation or availability check is not proof of ownership and must not be described as such.

## 3. SEO verification flow

The verification page is located under the SEO navigation at:

`/dashboard/seo/domain-verification`

The active Workspace must already have an active canonical Website. Only a Workspace administrator (or super administrator under the existing role hierarchy) may start or confirm verification. Other Workspace members may read the status.

The current implementation uses DNS TXT verification:

1. Resolve the active Website inside the authenticated tenant context.
2. Create a short-lived signed challenge bound to the authenticated user, session-token hash, and exact canonical domain.
3. Return the TXT record name/value to the administrator; never persist the raw token or nonce.
4. Resolve the TXT record on the server and require an exact value match.
5. In one conditional SQL statement, lock and confirm the active tenant-owned Website, recheck that the session is still unrevoked/unexpired and bound to the same Workspace, recheck that the actor still has an administrator membership, and consume the matching, unexpired, unused challenge.
6. Retain the successful consumed challenge as durable evidence. Its domain links it to the Website because canonical Website domains are globally unique. The record retains the actor (`user_id`), method (DNS TXT by construction), and verification timestamp (`consumed_at`).
7. Derive verification status by joining successful consumed evidence to the active Website's current canonical domain.

Cleanup may delete expired, unconsumed challenges. Successful consumed evidence must not be deleted by challenge-expiry cleanup.

## 4. Security and evidence limits

- All authorization is server-side; client state is never accepted as proof.
- Challenge signatures use the server-only `DOMAIN_VERIFICATION_SECRET`.
- Session binding uses a SHA-256 hash of the current session token; the raw session token is never stored in the challenge table.
- Challenges are user-, session-, domain-, expiry-, and single-use-bound.
- Wrong user/session/domain/Workspace, expired or replayed challenges, missing DNS records, missing Websites, and soft-deleted Websites fail closed.
- Status is resolved against the Website's current canonical domain. A changed domain does not inherit proof for a different domain.
- A successful DNS challenge proves control at the time of verification; it is not continuous DNS monitoring or a guarantee of perpetual ownership. Any SEO operation that requires fresh/current authority must define an explicit freshness window, re-verification rule, or periodic DNS recheck before relying on the evidence.
- Verification alone does not grant an SEO subscription, enable SEO runs, or grant access to other product areas.

## 5. Data and migration boundary

The current relocation deliberately reuses the existing `domain_verification_challenges` table created by migration 0024. No new table, column, migration, snapshot, or journal entry is introduced in this PR.

This avoids collision with open PR #218, which owns the next migration sequence and modifies the Workspace/Website domain contract. The existing challenge table is treated as a durable evidence log by retaining successful consumed rows; only expired unconsumed challenges are removed.

If a future requirement needs direct `website_id` or `organization_id` foreign-key storage, implement it as a separately reviewed migration after PR #218 is merged. Do not silently add a second migration with the same sequence number.

## 6. Regression boundaries

This relocation must not change:

- Brand onboarding data capture or completion order, except removing domain-ownership proof.
- Website URL validation, SSRF defenses, or domain uniqueness.
- Workspace provisioning and recovery.
- Pricing, Quote, checkout, payment, or fulfillment behavior.
- AEO/GEO permissions or service entitlements.
- Production databases, deployments, or existing pull requests.

The remaining Brand onboarding work (account type, Website, Brand identity, geography/language, bounded Crawl, competitor discovery/confirmation, initial Brand Intelligence, then pricing) is tracked separately under TASK-297.

