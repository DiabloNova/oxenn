# SEO Domain Verification Handoff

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
