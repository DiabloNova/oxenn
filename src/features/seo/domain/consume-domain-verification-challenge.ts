import type { PoolClient } from "pg";

export type SeoDomainVerificationChallengeConsumptionInput = {
  websiteId: string;
  organizationId: string;
  domain: string;
  challengeId: string;
  userId: string;
  sessionTokenHash: string;
  nonceHash: string;
  expiresAt: Date;
};

export type SeoDomainVerificationChallengeConsumptionResult = {
  domain: string;
  status: "verified";
  method: "dns_txt";
  verifiedAt: Date;
};

type QueryClient = Pick<PoolClient, "query">;

/**
 * Atomically revalidates and consumes one SEO domain-verification challenge.
 *
 * The caller owns the surrounding transaction. This operation deliberately
 * performs no DNS work and does not begin, commit, or roll back transactions.
 */
export async function consumeSeoDomainVerificationChallenge(
  client: QueryClient,
  input: SeoDomainVerificationChallengeConsumptionInput,
): Promise<SeoDomainVerificationChallengeConsumptionResult | null> {
  const { rows } = await client.query<SeoDomainVerificationChallengeConsumptionResult>(
    `WITH active_organization AS MATERIALIZED (
           SELECT organization.id
           FROM organizations AS organization
           WHERE organization.id = $2
             AND organization.deleted_at IS NULL
           FOR SHARE
         ),
         active_website AS MATERIALIZED (
           SELECT website.id, website.domain
           FROM websites AS website
           INNER JOIN active_organization AS organization
             ON organization.id = website.organization_id
           WHERE website.id = $1
             AND website.organization_id = $2
             AND website.domain = $3
             AND website.deleted_at IS NULL
           FOR UPDATE OF website
         ),
         active_session AS MATERIALIZED (
           SELECT active_session.token_hash
           FROM sessions AS active_session
           WHERE active_session.user_id = $5
             AND active_session.token_hash = $6
             AND active_session.workspace_id = $2
             AND active_session.revoked_at IS NULL
             AND active_session.expires_at > statement_timestamp()
           FOR SHARE
         ),
         active_membership AS MATERIALIZED (
           SELECT membership.user_id
           FROM organization_members AS membership
           INNER JOIN active_organization AS organization
             ON organization.id = membership.organization_id
           WHERE membership.user_id = $5
             AND membership.organization_id = $2
             AND membership.role IN ('workspace_admin', 'super_admin')
           FOR SHARE OF membership
         ),
         consumed_challenge AS (
           UPDATE domain_verification_challenges AS challenge
           SET consumed_at = statement_timestamp()
           FROM active_website
           WHERE challenge.id = $4
             AND challenge.user_id = $5
             AND challenge.session_token_hash = $6
             AND challenge.domain = active_website.domain
             AND challenge.nonce_hash = $7
             AND challenge.expires_at = $8
             AND challenge.expires_at > statement_timestamp()
             AND challenge.consumed_at IS NULL
             AND EXISTS (
               SELECT 1
               FROM active_session
               WHERE active_session.token_hash = challenge.session_token_hash
             )
             AND EXISTS (
               SELECT 1
               FROM active_membership
               WHERE active_membership.user_id = challenge.user_id
             )
           RETURNING challenge.domain, challenge.user_id, challenge.consumed_at
         )
         SELECT active_website.domain,
                'verified'::text AS status,
                'dns_txt'::text AS method,
                consumed_challenge.consumed_at AS "verifiedAt"
         FROM active_website
         INNER JOIN consumed_challenge
           ON consumed_challenge.domain = active_website.domain`,
    [
      input.websiteId,
      input.organizationId,
      input.domain,
      input.challengeId,
      input.userId,
      input.sessionTokenHash,
      input.nonceHash,
      input.expiresAt,
    ],
  );

  return rows[0] ?? null;
}
