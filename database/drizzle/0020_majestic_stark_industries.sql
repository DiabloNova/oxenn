-- Workspace website integrity: one permanent website slot per organization.
-- Preflight is read-only. Existing duplicate websites or cross-workspace child
-- references must be resolved explicitly before this migration can proceed.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM websites
    GROUP BY organization_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Workspace website integrity preflight failed: at least one organization owns multiple website rows (including soft-deleted rows). Resolve duplicates explicitly before retrying.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pages AS p
    JOIN websites AS w ON w.id = p.website_id
    WHERE p.organization_id <> w.organization_id
  ) THEN
    RAISE EXCEPTION
      'Workspace website integrity preflight failed: pages contains a website reference owned by another organization. Repair tenant ownership explicitly before retrying.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM monitoring_configs AS mc
    JOIN websites AS w ON w.id = mc.website_id
    WHERE mc.organization_id <> w.organization_id
  ) THEN
    RAISE EXCEPTION
      'Workspace website integrity preflight failed: monitoring_configs contains a website reference owned by another organization. Repair tenant ownership explicitly before retrying.';
  END IF;
END
$$;
--> statement-breakpoint
ALTER TABLE "monitoring_configs" DROP CONSTRAINT "monitoring_configs_website_id_websites_id_fk";
--> statement-breakpoint
ALTER TABLE "pages" DROP CONSTRAINT "pages_website_id_websites_id_fk";
--> statement-breakpoint
DROP INDEX "idx_websites_domain_org";
--> statement-breakpoint
DROP INDEX "idx_websites_organization";
--> statement-breakpoint
-- PostgreSQL requires a unique referenced key before the composite FKs are added.
CREATE UNIQUE INDEX "idx_websites_id_organization_id_fk"
  ON "websites" USING btree ("id", "organization_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "idx_websites_organization"
  ON "websites" USING btree ("organization_id");
--> statement-breakpoint
ALTER TABLE "monitoring_configs"
  ADD CONSTRAINT "monitoring_configs_website_id_organization_id_websites_id_organization_id_fk"
  FOREIGN KEY ("website_id", "organization_id")
  REFERENCES "public"."websites"("id", "organization_id")
  ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pages"
  ADD CONSTRAINT "pages_website_id_organization_id_websites_id_organization_id_fk"
  FOREIGN KEY ("website_id", "organization_id")
  REFERENCES "public"."websites"("id", "organization_id")
  ON DELETE cascade ON UPDATE no action;
