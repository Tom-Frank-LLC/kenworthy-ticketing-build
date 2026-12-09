-- Today's Program: one fixed address, /program, that shows whichever program
-- the staff have put live. BRIEF-todays-program.md.
--
-- A visiting opera or touring show brings its own program, and the house used
-- to print it. Now a QR code in the lobby or on the seats opens /program, and
-- staff swap what that page shows from /staff. The QR code never changes, so it
-- can be printed once and laminated.
--
-- The decisions, and why:
--
--   STAFF, not admin, may write. The people putting a program up on show day
--   are house staff at the counter, and the counter side of the app is /staff.
--   has_role(_, 'staff') already admits admin and superadmin
--   (20261008233835), so one check covers everyone who should have it.
--
--   ONE live program at a time, enforced by a partial unique index rather than
--   by the screen. Going live is set_live_program(), which clears the old one
--   and sets the new one in a single transaction. Two separate client updates
--   would leave a window with nothing live, and a failure between them would
--   leave it that way with no error the patron could see.
--
--   PAGES ARE IMAGES. A PDF is rendered to page images in the uploader's
--   browser (src/lib/pdfPages.ts, as the festival upload does) because a phone
--   in a dark theatre should scroll down a program, not open a PDF viewer. The
--   PDF itself is kept as pdf_path, offered as a download for anyone who wants
--   to zoom into the text. An uploaded image is one page and has no PDF.
--   Width and height are stored per page so the patron's page reserves each
--   image's space before it loads and does not jump while they read.
--
--   The bucket is PUBLIC and UNLISTED, like festival-programs: a program is
--   handed to every seat, so there is nothing in it to protect. The bytes of a
--   program that is not live are reachable by their timestamped URL. The row
--   policy hides everything but the live row from anon, and no anon policy
--   lets storage be listed (20261006225936).

INSERT INTO storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
VALUES (
  'show-programs', 'show-programs', true,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
  52428800  -- 50 MB: a touring company's full-colour booklet PDF can be large.
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      allowed_mime_types = EXCLUDED.allowed_mime_types,
      file_size_limit = EXCLUDED.file_size_limit;

-- Staff need SELECT as well as DELETE: Storage's remove() reads the object first.
CREATE POLICY "Staff can read show program objects"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'show-programs' AND public.has_role(auth.uid(), 'staff'::app_role));

CREATE POLICY "Staff can upload show programs"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'show-programs' AND public.has_role(auth.uid(), 'staff'::app_role));

CREATE POLICY "Staff can delete show programs"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'show-programs' AND public.has_role(auth.uid(), 'staff'::app_role));

CREATE TABLE public.show_programs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  pdf_path      text,
  pages         jsonb NOT NULL
                CHECK (jsonb_typeof(pages) = 'array' AND jsonb_array_length(pages) BETWEEN 1 AND 200),
  is_live       boolean NOT NULL DEFAULT false,
  last_live_at  timestamptz,
  uploaded_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.show_programs IS
  'Programs for visiting shows, shown to patrons at /program (Today''s Program) by QR code. At most one row is live; the page shows it. Earlier uploads stay so a returning show can be put live again.';
COMMENT ON COLUMN public.show_programs.pages IS
  'The program as page images, in reading order: [{"path": "<object in show-programs>", "width": n, "height": n}, ...]. Rendered from the PDF in the uploader''s browser, or the uploaded image(s) themselves.';
COMMENT ON COLUMN public.show_programs.pdf_path IS
  'The uploaded PDF, offered as a download beside the page images. Null when the program was uploaded as images.';
COMMENT ON COLUMN public.show_programs.is_live IS
  'Whether /program shows this row. At most one row is live (show_programs_one_live). Change it with set_live_program(), not a direct update.';

CREATE UNIQUE INDEX show_programs_one_live ON public.show_programs (is_live) WHERE is_live;

ALTER TABLE public.show_programs ENABLE ROW LEVEL SECURITY;

-- The public may read the live program and nothing else.
CREATE POLICY "The live show program is public"
ON public.show_programs FOR SELECT
USING (is_live OR public.has_role(auth.uid(), 'staff'::app_role));

CREATE POLICY "Staff can add show programs"
ON public.show_programs FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'staff'::app_role));

CREATE POLICY "Staff can change show programs"
ON public.show_programs FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'staff'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'staff'::app_role));

CREATE POLICY "Staff can remove show programs"
ON public.show_programs FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'staff'::app_role));

-- Supabase's default ACL hands every new table to anon whole. Take that back
-- and grant only what /program reads; uploaded_by is nobody's business.
REVOKE ALL ON public.show_programs FROM anon;
GRANT SELECT (id, title, pdf_path, pages, is_live) ON public.show_programs TO anon;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.show_programs FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.show_programs TO authenticated;
GRANT ALL ON public.show_programs TO service_role;

-- Put one program live, or (NULL) take the page down. SECURITY INVOKER, so the
-- policies above still decide; the role check is here only to turn a silent
-- zero-row update into an error the staff screen can show.
CREATE OR REPLACE FUNCTION public.set_live_program(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_count int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'staff'::app_role) THEN
    RAISE EXCEPTION 'Only staff can change today''s program' USING ERRCODE = '42501';
  END IF;

  UPDATE public.show_programs
     SET is_live = false
   WHERE is_live AND id IS DISTINCT FROM p_id;

  IF p_id IS NOT NULL THEN
    UPDATE public.show_programs
       SET is_live = true, last_live_at = now()
     WHERE id = p_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count = 0 THEN
      RAISE EXCEPTION 'That program no longer exists' USING ERRCODE = 'P0002';
    END IF;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_live_program(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_live_program(uuid) TO authenticated, service_role;
