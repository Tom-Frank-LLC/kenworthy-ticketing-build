-- The popup's small heading and the line under its heading, editable per
-- newsletter. BRIEF-newsletter-popup.md.
--
-- Tom (17 Dec 2026), after 20261217192526 left the popup with only its
-- heading: bring back "From the Kenworthy" and "Our letter to the community,
-- 6 pages", as editable text this time.
--
--   popup_eyebrow      the small line above the heading. '' hides it.
--   popup_description  the line under the heading. {pages} is replaced with
--                      the page count when it is shown. '' hides it.

ALTER TABLE public.newsletters
  ADD COLUMN popup_eyebrow text NOT NULL DEFAULT 'From the Kenworthy'
    CHECK (length(popup_eyebrow) <= 80),
  ADD COLUMN popup_description text NOT NULL DEFAULT 'Our letter to the community, {pages} pages.'
    CHECK (length(popup_description) <= 300);

COMMENT ON COLUMN public.newsletters.popup_eyebrow IS
  'The small line above the popup''s heading. Empty: not shown.';
COMMENT ON COLUMN public.newsletters.popup_description IS
  'The line under the popup''s heading. {pages} becomes the page count. Empty: not shown.';

GRANT SELECT (popup_eyebrow, popup_description) ON public.newsletters TO anon;
