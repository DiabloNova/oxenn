ALTER TABLE "faq_opportunities" DROP CONSTRAINT "faq_opportunities_aeo_analysis_id_aeo_analyses_id_fk";
--> statement-breakpoint
ALTER TABLE "kg_alignments" DROP CONSTRAINT "kg_alignments_aeo_analysis_id_aeo_analyses_id_fk";
--> statement-breakpoint
ALTER TABLE "faq_opportunities" ADD CONSTRAINT "faq_opportunities_aeo_analysis_id_tenant_id_fkey" FOREIGN KEY ("aeo_analysis_id","tenant_id") REFERENCES "public"."aeo_analyses"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kg_alignments" ADD CONSTRAINT "kg_alignments_aeo_analysis_id_tenant_id_fkey" FOREIGN KEY ("aeo_analysis_id","tenant_id") REFERENCES "public"."aeo_analyses"("id","tenant_id") ON DELETE cascade ON UPDATE no action;