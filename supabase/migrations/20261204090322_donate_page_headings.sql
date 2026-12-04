-- The /donate headings become editable, alongside its prose.
--
-- 20261204000916 kept the headings in the component, on the view that only
-- the paragraphs were copy. That stopped holding when editing moved onto the
-- page itself (Dec 2026): staff now edit the words where they appear, and a
-- heading they can see but not change reads as a fault. The donation form
-- (amounts, field labels, the Donate button, the tax-ID line) stays in code.
--
--   eyebrow       the small line above the title ("Support the Mission")
--   heading       the page title ("Keep the Marquee Lit"), the page's <h1>
--   mail_heading  above the mailing address
--   ways_heading  above the other ways to give
--
-- Plain text, not editor HTML: a heading takes no formatting. NOT NULL with
-- the current wording as the default, which also fills the existing row.
-- An empty sub-heading hides that heading; the page refuses to save an empty
-- title, so the page always keeps its <h1>.

ALTER TABLE public.donate_page_content
  ADD COLUMN IF NOT EXISTS eyebrow      text NOT NULL DEFAULT 'Support the Mission',
  ADD COLUMN IF NOT EXISTS heading      text NOT NULL DEFAULT 'Keep the Marquee Lit',
  ADD COLUMN IF NOT EXISTS mail_heading text NOT NULL DEFAULT 'Or Mail Your Support',
  ADD COLUMN IF NOT EXISTS ways_heading text NOT NULL DEFAULT 'Additional Ways to Support';

-- The grants and policies on the table already cover new columns: anon and
-- authenticated SELECT, and UPDATE for has_role(..., 'staff').

COMMENT ON TABLE public.donate_page_content IS
  'Single row. The words on /donate: its headings (plain text) and its prose blocks (rich-text editor HTML, sanitised on display), edited in place on /donate by signed-in staff. An empty block or sub-heading hides that part of the page.';
