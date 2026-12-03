-- The new execution reference is required, so legacy occurrences cannot be
-- assigned fabricated execution IDs. Lock the table before checking so no
-- old writer can insert a row between the preflight and the NOT NULL change.
LOCK TABLE "citation_occurrences" IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
-- The migration role owns this table but is subject to FORCE RLS. Temporarily
-- disable RLS inside this transaction so the preflight sees every workspace.
ALTER TABLE "citation_occurrences" DISABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "citation_occurrences" LIMIT 1) THEN
    RAISE EXCEPTION
      'Migration 0021 preflight failed: citation_occurrences contains legacy rows without execution provenance. Resolve or archive these rows explicitly before retrying; no rows were modified.';
  END IF;
END
$$;
--> statement-breakpoint
-- Drizzle runs this migration transactionally. If the preflight or any later
-- statement fails, rollback restores the original RLS state and all DDL.
ALTER TABLE "citation_occurrences" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "citation_occurrences" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "citation_occurrences" DROP CONSTRAINT "citation_occurrences_source_id_citation_sources_id_fk";
--> statement-breakpoint
DROP INDEX "idx_citation_occurrences_source";
--> statement-breakpoint
ALTER TABLE "citation_occurrences" ALTER COLUMN "citation_position" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "citation_occurrences" ALTER COLUMN "occurred_at" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "citation_occurrences" ADD COLUMN "execution_id" uuid NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_citation_sources_organization_id_id" ON "citation_sources" USING btree ("organization_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_prompt_executions_organization_id_id" ON "prompt_executions" USING btree ("organization_id","id");
--> statement-breakpoint
ALTER TABLE "citation_occurrences" ADD CONSTRAINT "fk_citation_occurrences_source_tenant" FOREIGN KEY ("organization_id","source_id") REFERENCES "public"."citation_sources"("organization_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "citation_occurrences" ADD CONSTRAINT "fk_citation_occurrences_execution_tenant" FOREIGN KEY ("organization_id","execution_id") REFERENCES "public"."prompt_executions"("organization_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "idx_citation_occurrences_execution" ON "citation_occurrences" USING btree ("organization_id","execution_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_citation_occurrences_execution_position" ON "citation_occurrences" USING btree ("organization_id","execution_id","citation_position");
--> statement-breakpoint
CREATE INDEX "idx_citation_occurrences_source" ON "citation_occurrences" USING btree ("organization_id","source_id");
