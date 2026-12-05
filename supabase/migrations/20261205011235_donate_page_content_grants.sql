-- donate_page_content (20261204000916) granted SELECT to anon and SELECT,
-- UPDATE to authenticated without revoking first, so Supabase's default
-- privileges on a new table stayed: TRUNCATE, REFERENCES and TRIGGER for both.
-- TRUNCATE is not subject to RLS. PostgREST offers no way to send one, so it
-- was not reachable from the API, but supabase/tests/anon_surface flags it and
-- the grant should not exist. Reset to exactly what the page needs.
REVOKE ALL ON public.donate_page_content FROM anon, authenticated;
GRANT SELECT ON public.donate_page_content TO anon;
GRANT SELECT, UPDATE ON public.donate_page_content TO authenticated;
