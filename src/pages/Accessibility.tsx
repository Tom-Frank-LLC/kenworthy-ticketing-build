import { ContactBlock, H2, LegalDoc } from '@/components/LegalDoc';
import { Copy, CopyRich, useCopy } from '@/components/siteCopy/Copy';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { ACCESSIBILITY_COPY } from '@/content/copy/accessibility';

/**
 * The accessibility statement.
 *
 * This page was a ComingSoon stub. #237 put KPAC's own facility list into that
 * stub's blurb, which was the right content in a page that could not hold it —
 * one paragraph, still headed "a full accessibility guide is in progress".
 * This is that guide.
 *
 * **The building facts are KPAC's, verbatim from #237**, and they are the
 * authority: one ADA restroom, wheelchair seating, stairless entry and access
 * throughout the entire auditorium, a stage lift, assistive listening devices,
 * and open caption screening options. An earlier draft of this page derived a
 * similar list from §4 of the Terms of Use and got it wrong in both directions
 * — it said "restrooms" plural, and it missed the stage lift and the stairless
 * entry entirely. If any of this changes, change it here and in
 * `src/pages/Terms.tsx`, which carries an overlapping subset.
 *
 * The digital half deliberately states a *target* and its current gaps rather
 * than a bare conformance claim. "Conforms to WCAG 2.2 AA" is a sentence a
 * plaintiff gets to test; "here is the standard we work to, here is what is
 * not there yet, here is a human who will help you today" is both truthful and
 * the stronger position. Keep the known-limitations list honest — see
 * docs/accessibility-audit.md, and update it when those items close.
 *
 * The wording now lives in src/content/copy/accessibility.ts, where admins can
 * change it (site copy, Dec 2026). The paragraphs above still apply to it.
 */
export default function Accessibility() {
  return (
    <SiteCopyPage page={ACCESSIBILITY_COPY}>
      <AccessibilityDoc />
    </SiteCopyPage>
  );
}

/**
 * The body copy is formatted text from the site-copy registry
 * (src/content/copy/accessibility.ts), one block per section. These classes
 * make that block look the way LegalDoc's <P> and <Bullets> did: the same
 * paragraph spacing, and the small accent dot in place of a list marker.
 */
const BODY = [
  'mb-4 font-serif text-muted-foreground leading-relaxed',
  '[&_p]:my-4 [&_ul]:my-4 [&_a]:underline-offset-4',
  '[&_ul]:list-none [&_ul]:ps-0 [&_li]:my-3 [&_li]:relative [&_li]:ps-[1.125rem]',
  '[&_li]:before:absolute [&_li]:before:left-0 [&_li]:before:top-2 [&_li]:before:h-1.5 [&_li]:before:w-1.5',
  '[&_li]:before:rounded-full [&_li]:before:bg-accent',
].join(' ');

// LegalDoc (shared with /privacy and /terms) takes its kicker, title and date
// as strings, so those three are read with useCopy and, while editing, are
// listed under the page in "Also on this page" rather than edited in place.
function AccessibilityDoc() {
  return (
    <LegalDoc
      kicker={useCopy('hero.kicker')}
      title={useCopy('hero.title')}
      seoTitle="Accessibility — Kenworthy Performing Arts Centre"
      description="Wheelchair seating, stairless entry, assistive listening, a stage lift and open-caption screenings at the Kenworthy Performing Arts Centre in Moscow, Idaho — and how to reach us with an access request."
      path="/accessibility"
      lastUpdated={useCopy('hero.last_updated')}
    >
      <CopyRich k="intro" className={BODY} />

      <H2>
        <Copy k="building.heading" />
      </H2>
      <CopyRich k="building.body" className={BODY} />

      <H2>
        <Copy k="website.heading" />
      </H2>
      <CopyRich k="website.body" className={BODY} />

      <H2>
        <Copy k="gaps.heading" />
      </H2>
      <CopyRich k="gaps.body" className={BODY} />

      <H2>
        <Copy k="report.heading" />
      </H2>
      <CopyRich k="report.body" className={BODY} />
      <ContactBlock />
    </LegalDoc>
  );
}
