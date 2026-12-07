ALTER TABLE "faq_opportunities" DROP CONSTRAINT "faq_opportunities_aeo_analysis_id_aeo_analyses_id_fk";
--> statement-breakpoint
ALTER TABLE "kg_alignments" DROP CONSTRAINT "kg_alignments_aeo_analysis_id_aeo_analyses_id_fk";
--> statement-breakpoint
DROP INDEX "idx_faq_opps_analysis";
--> statement-breakpoint
DROP INDEX "idx_kg_alignments_analysis";
--> statement-breakpoint
ALTER TABLE "aeo_analyses" ALTER COLUMN "target_keyword" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "kg_alignments" ALTER COLUMN "confidence" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "kg_alignments" ALTER COLUMN "confidence" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "aeo_analyses" ADD COLUMN "page_id" uuid;
--> statement-breakpoint
ALTER TABLE "aeo_analyses" ADD COLUMN "scoring_version" text;
--> statement-breakpoint
ALTER TABLE "aeo_analyses" ADD COLUMN "analyzer_version" text;
--> statement-breakpoint
ALTER TABLE "faq_opportunities" ADD COLUMN "source_type" text;
--> statement-breakpoint
ALTER TABLE "faq_opportunities" ADD COLUMN "evidence_source_id" uuid;
--> statement-breakpoint
ALTER TABLE "faq_opportunities" ADD COLUMN "priority" text;
--> statement-breakpoint
ALTER TABLE "faq_opportunities" ADD COLUMN "status" text;
--> statement-breakpoint
ALTER TABLE "kg_alignments" ADD COLUMN "alignment_type" text;
--> statement-breakpoint
ALTER TABLE "kg_alignments" ADD COLUMN "property_name" text;
--> statement-breakpoint
ALTER TABLE "kg_alignments" ADD COLUMN "expected_value" text;
--> statement-breakpoint
ALTER TABLE "kg_alignments" ADD COLUMN "actual_value" text;
--> statement-breakpoint
-- The referenced composite candidate key must exist before its foreign keys.
CREATE UNIQUE INDEX "idx_aeo_analyses_id_tenant_id_fk" ON "aeo_analyses" USING btree ("id","tenant_id");
--> statement-breakpoint
ALTER TABLE "aeo_analyses" ADD CONSTRAINT "aeo_analyses_page_id_tenant_id_fkey" FOREIGN KEY ("page_id","tenant_id") REFERENCES "public"."pages"("id","organization_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "faq_opportunities" ADD CONSTRAINT "faq_opportunities_aeo_analysis_id_tenant_id_fkey" FOREIGN KEY ("aeo_analysis_id","tenant_id") REFERENCES "public"."aeo_analyses"("id","tenant_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "kg_alignments" ADD CONSTRAINT "kg_alignments_aeo_analysis_id_tenant_id_fkey" FOREIGN KEY ("aeo_analysis_id","tenant_id") REFERENCES "public"."aeo_analyses"("id","tenant_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "idx_aeo_analyses_tenant_page_versions" ON "aeo_analyses" USING btree ("tenant_id","page_id","analyzer_version","scoring_version") WHERE page_id IS NOT NULL AND analyzer_version IS NOT NULL AND scoring_version IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX "idx_faq_opps_analysis_question" ON "faq_opportunities" USING btree ("tenant_id","aeo_analysis_id","question_text");
--> statement-breakpoint
CREATE UNIQUE INDEX "idx_kg_alignments_analysis_entity_property" ON "kg_alignments" USING btree ("tenant_id","aeo_analysis_id","alignment_type","entity_name",COALESCE("property_name", '')) WHERE alignment_type IS NOT NULL;
--> statement-breakpoint
CREATE INDEX "idx_faq_opps_analysis" ON "faq_opportunities" USING btree ("aeo_analysis_id","tenant_id");
--> statement-breakpoint
CREATE INDEX "idx_kg_alignments_analysis" ON "kg_alignments" USING btree ("aeo_analysis_id","tenant_id");
--> statement-breakpoint
ALTER TABLE "faq_opportunities" ADD CONSTRAINT "faq_opportunities_priority_check" CHECK (priority IS NULL OR priority IN ('low', 'medium', 'high'));
--> statement-breakpoint
ALTER TABLE "faq_opportunities" ADD CONSTRAINT "faq_opportunities_status_check" CHECK (status IS NULL OR status IN ('active', 'implemented', 'ignored'));
--> statement-breakpoint
ALTER TABLE "kg_alignments" ADD CONSTRAINT "kg_alignments_alignment_type_check" CHECK (alignment_type IS NULL OR alignment_type IN ('kg_to_content', 'content_to_kg'));
