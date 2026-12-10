import { Heart } from 'lucide-react';
import { SEO } from '@/components/SEO';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { Copy } from '@/components/siteCopy/Copy';
import { SPONSORS_COPY } from '@/content/copy/sponsors';

/**
 * The public sponsors page.
 *
 * It used to open with a "Current Sponsorship Opportunities" section fed live
 * from `sponsorship_opportunities`. The section is gone, and so is the query —
 * this was its only reader, so leaving it would have fetched the table on every
 * visit to render nothing. The admin Sponsors tab still manages the rows, and
 * SponsorshipOpportunityCard is still there to render them, so putting the
 * section back is a matter of restoring this component, not the data.
 */
export default function Sponsors() {
  return (
    <div className="container py-16 max-w-5xl">
      <SEO
        title="Our Sponsors — Kenworthy Performing Arts Centre"
        description="Meet the foundations, businesses, and friends whose support sustains Kenworthy, Moscow Idaho's historic non-profit cinema and performing arts centre."
      />
      <SiteCopyPage page={SPONSORS_COPY}>
      <header className="text-center mb-14">
        <Copy k="intro.eyebrow" as="p" className="text-xs uppercase tracking-[0.3em] text-accent font-display mb-3" />
        <Copy k="intro.heading" as="h1" className="font-display text-5xl md:text-6xl uppercase tracking-wide text-foreground mb-6" />
        <Copy k="intro.body" as="p" className="font-serif italic text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed" />
      </header>

      <figure className="border-l-2 border-accent/40 pl-6 max-w-2xl mx-auto mb-16">
        <Copy k="quote.text" as="blockquote" className="font-serif italic text-lg text-foreground/90 leading-relaxed" />
        <Copy k="quote.attribution" as="figcaption" className="font-display uppercase tracking-wider text-xs text-muted-foreground mt-3" />
      </figure>

      <section className="border-t border-accent/20 pt-12 max-w-3xl mx-auto text-center">
        <Copy k="invest.eyebrow" as="p" className="text-xs uppercase tracking-[0.3em] text-accent font-display mb-3" />
        <Copy k="invest.heading" as="h2" className="font-display text-3xl uppercase tracking-wide text-foreground mb-6" />
        <Copy k="invest.paragraph_1" as="p" className="font-serif text-muted-foreground leading-relaxed mb-4" />
        <Copy k="invest.paragraph_2" as="p" className="font-serif text-muted-foreground leading-relaxed mb-8" />
        <a
          href="mailto:events@kenworthy.org?subject=Becoming%20a%20Kenworthy%20Investor"
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-display uppercase tracking-wider text-sm px-8 py-3 hover:bg-primary/90 transition-colors"
        >
          <Heart className="h-4 w-4" />
          Get the Investor Packet
        </a>
      </section>
      </SiteCopyPage>
    </div>
  );
}
