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
