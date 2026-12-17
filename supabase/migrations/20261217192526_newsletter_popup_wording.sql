-- Newsletter popup wording, editable per newsletter. BRIEF-newsletter-popup.md.
--
-- Tom (17 Dec 2026): the popup should read just "Our End of Year letter",
-- not an eyebrow, the title and a page count, and that text must be editable.
-- Per newsletter rather than site-wide, because the next one may not be an
-- end-of-year letter and its popup should not say it is.
--
--   popup_heading  the popup's only heading. Null falls back to the title.
--   read_label     the button that opens the letter.

ALTER TABLE public.newsletters
  ADD COLUMN popup_heading text
    CHECK (popup_heading IS NULL OR length(btrim(popup_heading)) BETWEEN 1 AND 200),
  ADD COLUMN read_label text NOT NULL DEFAULT 'Read the letter'
    CHECK (length(btrim(read_label)) BETWEEN 1 AND 60);

COMMENT ON COLUMN public.newsletters.popup_heading IS
  'The home page popup''s heading, e.g. "Our End of Year letter". Null: the title is used.';
COMMENT ON COLUMN public.newsletters.read_label IS
  'The popup button that opens /newsletter.';

-- The popup reads both, so anon needs them; the column grant is explicit
-- (20261217182218), so new columns are not public until granted here.
GRANT SELECT (popup_heading, read_label) ON public.newsletters TO anon;
