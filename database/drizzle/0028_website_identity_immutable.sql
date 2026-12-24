-- Website identity is permanent across active and soft-deleted states.
-- Drizzle models the table/index/FK shape, but not PostgreSQL triggers; this
-- custom migration enforces the domain contract for every direct SQL writer.
CREATE FUNCTION public.prevent_website_identity_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
  IF NEW.domain IS DISTINCT FROM OLD.domain
     OR NEW.normalized_url IS DISTINCT FROM OLD.normalized_url THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Website domain and normalized URL are immutable after creation.';
  END IF;

  RETURN NEW;
END;
$function$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.prevent_website_identity_mutation() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER websites_identity_immutable
BEFORE UPDATE
ON public.websites
FOR EACH ROW
EXECUTE FUNCTION public.prevent_website_identity_mutation();
