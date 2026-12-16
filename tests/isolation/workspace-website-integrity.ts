import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";

async function expectPostgresError(
  client: PoolClient,
  label: string,
  expectedCode: string,
  statement: string,
  values: readonly unknown[],
): Promise<void> {
  await client.query("BEGIN");
  await client.query("SAVEPOINT workspace_website_integrity");

  let actualCode: string | null = null;
  try {
    await client.query(statement, [...values]);
  } catch (error: unknown) {
    actualCode = (error as { code?: string }).code ?? null;
  }

  await client.query("ROLLBACK TO SAVEPOINT workspace_website_integrity");
  await client.query("RELEASE SAVEPOINT workspace_website_integrity");
  await client.query("COMMIT");

  if (actualCode !== expectedCode) {
    throw new Error(
      `${label}: expected PostgreSQL error ${expectedCode}, received ${actualCode ?? "success"}.`,
    );
  }
}

/**
 * Exercises the workspace-wide website uniqueness and composite tenant FKs
 * against the disposable PostgreSQL database used by the isolation suite.
 */
export async function verifyWorkspaceWebsiteIntegrity(
  client: PoolClient,
): Promise<number> {
  const organizationAId = randomUUID();
  const organizationBId = randomUUID();
  const organizationCId = randomUUID();
  const websiteAId = randomUUID();
  const websiteBId = randomUUID();
  const pageAId = randomUUID();
  const monitoringConfigAId = randomUUID();
  const suffix = randomUUID();

  try {
    await client.query(
      `INSERT INTO organizations (id, name, slug)
       VALUES
         ($1, 'Website integrity A', $2),
         ($3, 'Website integrity B', $4),
         ($5, 'Website integrity C', $6)`,
      [organizationAId, `website-integrity-a-${suffix}`, organizationBId, `website-integrity-b-${suffix}`, organizationCId, `website-integrity-c-${suffix}`],
    );

    // A soft-deleted website still consumes the workspace's permanent slot.
    await client.query(
      `INSERT INTO websites (id, organization_id, domain, normalized_url, deleted_at)
       VALUES ($1, $2, 'deleted.example.test', 'https://deleted.example.test', NOW())`,
      [websiteAId, organizationAId],
    );
    await expectPostgresError(
      client,
      "A second website was accepted after soft deletion",
      "23505",
      `INSERT INTO websites (organization_id, domain, normalized_url)
       VALUES ($1, 'second.example.test', 'https://second.example.test')`,
      [organizationAId],
    );

    // A different workspace must remain able to create its own website.
    await client.query(
      `INSERT INTO websites (id, organization_id, domain, normalized_url)
       VALUES ($1, $2, 'workspace-b.example.test', 'https://workspace-b.example.test')`,
      [websiteBId, organizationBId],
    );

    // Canonical domains are globally claimed across Workspaces, including
    // retained soft-deleted Website rows.
    await expectPostgresError(
      client,
      "A different Workspace claimed a domain held by a soft-deleted Website",
      "23505",
      `INSERT INTO websites (organization_id, domain, normalized_url)
       VALUES ($1, 'deleted.example.test', 'https://deleted.example.test')`,
      [organizationCId],
    );
    await expectPostgresError(
      client,
      "A different Workspace claimed a domain already owned by an active Website",
      "23505",
      `INSERT INTO websites (organization_id, domain, normalized_url)
       VALUES ($1, 'workspace-b.example.test', 'https://workspace-b.example.test')`,
      [organizationCId],
    );

    await client.query(
      `INSERT INTO pages (id, organization_id, website_id, url, normalized_url, path)
       VALUES ($1, $2, $3, 'https://deleted.example.test/', 'https://deleted.example.test/', '/')`,
      [pageAId, organizationAId, websiteAId],
    );
    await client.query(
      `INSERT INTO monitoring_configs (id, organization_id, website_id, target_url, crawl_policy)
       VALUES ($1, $2, $3, 'https://deleted.example.test', '{}'::jsonb)`,
      [monitoringConfigAId, organizationAId, websiteAId],
    );

    await expectPostgresError(
      client,
      "pages accepted a website owned by another workspace",
      "23503",
      `INSERT INTO pages (organization_id, website_id, url, normalized_url, path)
       VALUES ($1, $2, 'https://cross.example.test/', 'https://cross.example.test/', '/')`,
      [organizationBId, websiteAId],
    );
    await expectPostgresError(
      client,
      "monitoring_configs accepted a website owned by another workspace",
      "23503",
      `INSERT INTO monitoring_configs (organization_id, website_id, target_url, crawl_policy)
       VALUES ($1, $2, 'https://cross.example.test', '{}'::jsonb)`,
      [organizationBId, websiteAId],
    );
    await expectPostgresError(
      client,
      "pages allowed ownership to diverge from its website",
      "23503",
      "UPDATE pages SET organization_id = $1 WHERE id = $2",
      [organizationBId, pageAId],
    );
    await expectPostgresError(
      client,
      "monitoring_configs allowed ownership to diverge from its website",
      "23503",
      "UPDATE monitoring_configs SET organization_id = $1 WHERE id = $2",
      [organizationBId, monitoringConfigAId],
    );
    await expectPostgresError(
      client,
      "website ownership changed while tenant-owned children still reference it",
      "23503",
      "UPDATE websites SET organization_id = $1 WHERE id = $2",
      [organizationCId, websiteAId],
    );

    // Website identity remains immutable even after the row is soft-deleted.
    await expectPostgresError(
      client,
      "a soft-deleted Website domain was changed directly in PostgreSQL",
      "23514",
      "UPDATE websites SET domain = 'changed.example.test' WHERE id = $1",
      [websiteAId],
    );
    await expectPostgresError(
      client,
      "a soft-deleted Website normalized URL was changed directly in PostgreSQL",
      "23514",
      "UPDATE websites SET normalized_url = 'https://changed.example.test/' WHERE id = $1",
      [websiteAId],
    );

    // Identity immutability must not block legitimate lifecycle metadata changes.
    const metadataUpdate = await client.query(
      "UPDATE websites SET status = 'paused', updated_at = NOW() WHERE id = $1 RETURNING status",
      [websiteBId],
    );
    if (metadataUpdate.rows[0]?.status !== "paused") {
      throw new Error("Website identity guard blocked an allowed metadata update.");
    }

    return 11;
  } finally {
    await client.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [
      [organizationAId, organizationBId, organizationCId],
    ]);
  }
}
