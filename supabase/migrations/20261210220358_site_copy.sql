-- Site copy: the wording on the public pages, editable by admins.
--
-- Tom, 10 Dec 2026: admins should be able to change every heading, sub-heading
-- and paragraph on the public pages without a deploy. Donate, Press and
-- Backstage already have their own content tables; this covers the rest.
--
-- One row per edited field. A page's original wording stays in the code
-- (src/content/copy/*), which is what the page shows for any field with no
-- row here. So this table holds only what admins have changed, a field can be
-- put back to the original by deleting its row, and a page never goes blank if
-- the table cannot be read.
--
--   page   the page's id in the copy registry, e.g. 'home', 'rentals'
--   key    the field within the page, e.g. 'hero.title'
--   value  plain text for a heading, sanitised editor HTML for a body block
--          (the page renders it through RichText, which runs DOMPurify)
--
-- Anyone reads (they are the public pages' words). Only admin and superadmin
-- write: has_role(..., 'admin') admits superadmin and requires two-step
-- sign-in. Staff, who can edit Donate, cannot change site-wide copy.

CREATE TABLE public.site_copy (
  page text NOT NULL CHECK (page ~ '^[a-z0-9-]{1,40}$'),
  key text NOT NULL CHECK (key ~ '^[a-z0-9_.-]{1,80}$'),
  value text NOT NULL CHECK (char_length(value) <= 20000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  PRIMARY KEY (page, key)
);

-- Legacy default privileges hand anon and authenticated every right on a new
-- table, TRUNCATE included, which RLS does not cover. Take them back, then
-- grant what the pages and the editors use.
REVOKE ALL ON public.site_copy FROM anon;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.site_copy FROM authenticated;
GRANT SELECT (page, key, value) ON public.site_copy TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_copy TO authenticated;
GRANT ALL ON public.site_copy TO service_role;

ALTER TABLE public.site_copy ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read site copy"
  ON public.site_copy FOR SELECT
  USING (true);
CREATE POLICY "Admins write site copy"
  ON public.site_copy FOR ALL
  TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

-- Who changed a field last, and when, whichever way it was written (an upsert
-- that updates does not apply column defaults).
CREATE FUNCTION public.site_copy_stamp() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := coalesce(auth.uid(), NEW.updated_by);
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.site_copy_stamp() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_site_copy_stamp
  BEFORE INSERT OR UPDATE ON public.site_copy
  FOR EACH ROW EXECUTE FUNCTION public.site_copy_stamp();
