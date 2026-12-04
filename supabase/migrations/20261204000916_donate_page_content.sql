-- The /donate page's prose, editable from admin Pages > Donate.
--
-- Until now the wording lived in src/pages/Donate.tsx, so every change (the
-- December 2026 one: new amounts, 70%, a shorter appeal, a new closing line)
-- needed a build and a deploy. Staff should be able to change it themselves,
-- the way they already change the Press and Backstage pages.
--
-- Same shape as press_page_content and backstage_page_content: one row, ever.
-- `id boolean PRIMARY KEY CHECK (id)` admits only `true`, so a second row is a
-- primary-key violation, not a duplicate the page picks between at random. It is
-- seeded here and there is no INSERT or DELETE policy: the admin tab only
-- UPDATEs it.
--
-- Four blocks, each editor HTML from the shared rich-text editor (bold, lists,
-- links), sanitised by src/lib/richText.ts when shown, never trusted as HTML:
--   intro_html    the paragraph under "Keep the Marquee Lit"
--   mail_html     the address under "Or Mail Your Support"
--   ways_html     the entries under "Additional Ways to Support"
--   closing_html  the line at the bottom, with the email link
-- An empty block hides that section. The headings and the donation form itself
-- (amounts, fields, button) are not copy and stay in the component.
--
-- Seeded with the wording shipped in #448, so the page reads the same the
-- moment it switches to this row. src/lib/donatePage.ts (DEFAULT_DONATE_COPY)
-- holds the same text, shown only if this row cannot be read at all.

CREATE TABLE IF NOT EXISTS public.donate_page_content (
  id            boolean PRIMARY KEY DEFAULT true,
  intro_html    text,
  mail_html     text,
  ways_html     text,
  closing_html  text,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT donate_page_content_singleton CHECK (id)
);

COMMENT ON TABLE public.donate_page_content IS
  'Single row. The prose on /donate (intro, mailing address, additional ways to give, closing line), edited from admin Pages > Donate. Rich-text editor HTML, sanitised on display. An empty block hides its section.';

INSERT INTO public.donate_page_content (id, intro_html, mail_html, ways_html, closing_html)
VALUES (
  true,
  '<p>Operational income covers about 70% of what we need to maintain the historic building, exceptional programming, and our role as a community gathering space. The rest comes from passionate people like you. Your tax-deductible gift secures the future of the arts on the Palouse.</p>',
  '<p><strong>Kenworthy Performing Arts Centre</strong><br>PO Box 8126<br>Moscow, ID 83843</p>',
  '<p><strong>Qualified Charitable Distribution (QCD)</strong><br>A direct transfer of funds from your IRA custodian, payable to a qualified charity. QCDs can count toward satisfying your required minimum distributions (RMDs) for the year. Instruct the firm that manages your IRA to direct some or all of your RMD to Kenworthy.</p><p><strong>Stock Transfers</strong><br>Contact your broker or financial advisor to send an electronic transfer using:</p><ul><li><p>Tax ID #: 82-0519693</p></li><li><p>DTC #: 0361</p></li><li><p>Account #: 44906167</p></li><li><p>Broker: DA Davidson &amp; Co.</p></li><li><p>872 Troy Rd Ste 130, Moscow, ID 83843</p></li><li><p>Contact: Rusty Schatz, 208-883-5396 or rschatz@dadco.com</p></li></ul>',
  '<p>Would love to meet with you personally to discuss your desired level of giving. <a href="mailto:support@kenworthy.org?subject=Donation%20Inquiry">Send us an email</a> with any questions.</p>'
)
ON CONFLICT (id) DO NOTHING;

GRANT SELECT ON public.donate_page_content TO anon;
GRANT SELECT, UPDATE ON public.donate_page_content TO authenticated;
GRANT ALL ON public.donate_page_content TO service_role;

ALTER TABLE public.donate_page_content ENABLE ROW LEVEL SECURITY;

-- It is the copy on a public page, so reading it is unconditional.
CREATE POLICY "Donate page content viewable by everyone"
  ON public.donate_page_content FOR SELECT
  USING (true);

-- Staff-level, like press_page_content: the Pages tab is shown to admins today,
-- and opening it to other staff later should be a UI change, not a migration.
-- has_role(…,'staff') also admits admins and superadmins, and requires MFA.
CREATE POLICY "Staff can update donate page content"
  ON public.donate_page_content FOR UPDATE
  TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'staff'::app_role)))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'staff'::app_role)));

CREATE TRIGGER update_donate_page_content_updated_at
  BEFORE UPDATE ON public.donate_page_content
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
