-- Newsletters: the theatre's letter to its patrons (the 2026 end-of-year
-- "100 Year Anniversary Letter" first), read at /newsletter and offered once
-- in a popup on the home page. BRIEF-newsletter-popup.md.
--
-- The shape is Today's Program (20261209083945), deliberately: a PDF rendered
-- to page images in the uploader's browser, the PDF kept for download, one
-- row live at a time and a function that swaps it in one transaction. The
-- differences, and why:
--
--   ADMIN, not staff, may write. This is under Admin > Site beside Pages, and
--   the site's words and photos are admin-only (20261216181432). A program
--   goes up at the counter on show day; a newsletter is the board's letter.
--
--   The POPUP is separate from LIVE. `is_live` says /newsletter shows it;
--   `popup` and `popup_until` say whether the home page also offers it, and
--   until when (inclusive, a date in the theatre's time zone, decided by the
--   browser). The letter stays readable at its address after the popup
--   stops; taking it down is what removes it.
--
--   Who has seen the popup is not stored here. "Don't show this again" is the
--   visitor's own browser remembering the newsletter's id, so a new letter
--   asks once more and nothing about a visitor reaches the database.

INSERT INTO storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
VALUES (
  'newsletters', 'newsletters', true,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
  52428800  -- 50 MB: Canva's export of the 2026 letter is 16 MB.
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      allowed_mime_types = EXCLUDED.allowed_mime_types,
      file_size_limit = EXCLUDED.file_size_limit;

-- Admins need SELECT as well as DELETE: Storage's remove() reads the object first.
CREATE POLICY "Admins can read newsletter objects"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'newsletters' AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can upload newsletters"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'newsletters' AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete newsletters"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'newsletters' AND public.has_role(auth.uid(), 'admin'::app_role));

CREATE TABLE public.newsletters (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  pdf_path      text,
  pages         jsonb NOT NULL
                CHECK (jsonb_typeof(pages) = 'array' AND jsonb_array_length(pages) BETWEEN 1 AND 200),
  is_live       boolean NOT NULL DEFAULT false,
  popup         boolean NOT NULL DEFAULT true,
  popup_until   date,
  last_live_at  timestamptz,
  uploaded_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.newsletters IS
  'Newsletters to patrons, read at /newsletter and offered in a popup on the home page. At most one row is live. BRIEF-newsletter-popup.md.';
COMMENT ON COLUMN public.newsletters.pages IS
  'The newsletter as page images, in reading order: [{"path": "<object in newsletters>", "width": n, "height": n}, ...]. Page 1 is the popup''s picture.';
COMMENT ON COLUMN public.newsletters.popup IS
  'Whether the home page offers the live newsletter in a popup. Visitors who tick "Don''t show this again" are remembered by their own browser, not here.';
COMMENT ON COLUMN public.newsletters.popup_until IS
  'Last day (inclusive, America/Los_Angeles) the popup appears. Null: until it is switched off or the newsletter is taken down.';
COMMENT ON COLUMN public.newsletters.is_live IS
  'Whether /newsletter shows this row. At most one row is live (newsletters_one_live). Change it with set_live_newsletter(), not a direct update.';

CREATE UNIQUE INDEX newsletters_one_live ON public.newsletters (is_live) WHERE is_live;

ALTER TABLE public.newsletters ENABLE ROW LEVEL SECURITY;

-- The public may read the live newsletter and nothing else.
CREATE POLICY "The live newsletter is public"
ON public.newsletters FOR SELECT
USING (is_live OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can add newsletters"
ON public.newsletters FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can change newsletters"
ON public.newsletters FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can remove newsletters"
ON public.newsletters FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

-- Supabase's default ACL hands every new table to anon whole. Take that back
-- and grant only what the popup and /newsletter read.
REVOKE ALL ON public.newsletters FROM anon;
GRANT SELECT (id, title, pdf_path, pages, is_live, popup, popup_until) ON public.newsletters TO anon;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.newsletters FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.newsletters TO authenticated;
GRANT ALL ON public.newsletters TO service_role;

-- Put one newsletter live, or (NULL) take it down. SECURITY INVOKER, so the
-- policies above still decide; the role check only turns a silent zero-row
-- update into an error the admin screen can show.
CREATE OR REPLACE FUNCTION public.set_live_newsletter(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_count int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Only admins can change the newsletter' USING ERRCODE = '42501';
  END IF;

  UPDATE public.newsletters
     SET is_live = false
   WHERE is_live AND id IS DISTINCT FROM p_id;

  IF p_id IS NOT NULL THEN
    UPDATE public.newsletters
       SET is_live = true, last_live_at = now()
     WHERE id = p_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count = 0 THEN
      RAISE EXCEPTION 'That newsletter no longer exists' USING ERRCODE = 'P0002';
    END IF;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_live_newsletter(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_live_newsletter(uuid) TO authenticated, service_role;
