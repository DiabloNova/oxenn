DO $$
DECLARE
  faq_conflicts text;
  kg_conflicts text;
BEGIN
  SELECT string_agg(id::text, ', ' ORDER BY id)
    INTO faq_conflicts
    FROM (
      SELECT child.id
      FROM public.faq_opportunities AS child
      LEFT JOIN public.aeo_analyses AS parent ON parent.id = child.aeo_analysis_id
      WHERE parent.id IS NULL OR child.tenant_id IS DISTINCT FROM parent.tenant_id
      ORDER BY child.id
      LIMIT 10
    ) AS conflicts;

  SELECT string_agg(id::text, ', ' ORDER BY id)
    INTO kg_conflicts
    FROM (
      SELECT child.id
      FROM public.kg_alignments AS child
      LEFT JOIN public.aeo_analyses AS parent ON parent.id = child.aeo_analysis_id
      WHERE parent.id IS NULL OR child.tenant_id IS DISTINCT FROM parent.tenant_id
      ORDER BY child.id
      LIMIT 10
    ) AS conflicts;

  IF faq_conflicts IS NOT NULL OR kg_conflicts IS NOT NULL THEN
    RAISE EXCEPTION
      'Cannot add tenant-scoped AEO foreign keys: inspect faq_opportunities IDs [%] and kg_alignments IDs [%]. Reconcile each row with its owning analysis before retrying; no rows were modified.',
      COALESCE(faq_conflicts, 'none'),
      COALESCE(kg_conflicts, 'none');
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "faq_opportunities" DROP CONSTRAINT "faq_opportunities_aeo_analysis_id_aeo_analyses_id_fk";
--> statement-breakpoint
ALTER TABLE "kg_alignments" DROP CONSTRAINT "kg_alignments_aeo_analysis_id_aeo_analyses_id_fk";
--> statement-breakpoint
ALTER TABLE "faq_opportunities" ADD CONSTRAINT "faq_opportunities_aeo_analysis_id_tenant_id_fkey" FOREIGN KEY ("aeo_analysis_id","tenant_id") REFERENCES "public"."aeo_analyses"("id","tenant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kg_alignments" ADD CONSTRAINT "kg_alignments_aeo_analysis_id_tenant_id_fkey" FOREIGN KEY ("aeo_analysis_id","tenant_id") REFERENCES "public"."aeo_analyses"("id","tenant_id") ON DELETE cascade ON UPDATE no action;