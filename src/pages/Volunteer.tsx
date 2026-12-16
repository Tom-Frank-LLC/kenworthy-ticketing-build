import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { SEO } from '@/components/SEO';
import { HeartHandshake } from 'lucide-react';
import { VOLUNTEERING_COPY } from '@/content/copy/volunteering';
import { CoordinatorButtons } from '@/components/siteCopy/CoordinatorButtons';
import { useHiringEnabled } from '@/hooks/useHiringEnabled';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { Copy, CopyList, useCopy } from '@/components/siteCopy/Copy';
import { CopyImage } from '@/components/siteCopy/CopyImage';
import { VOLUNTEER_COPY } from '@/content/copy/volunteer';

import imgToday from '@/assets/optimized/history/kenworthy-today-marquee-night.webp';

// Ported from kenworthy.org/volunteer, with the roles, shift, and eligibility
// details the Kenworthy publishes alongside them on kenworthy.org/hiring.
// All of the page's words are site copy: its own (src/content/copy/volunteer.ts)
// and, shared with Hiring, the duties and the coordinator
// (src/content/copy/volunteering.ts).

export default function Volunteer() {
  const { enabled: hiringEnabled, loading: hiringLoading } = useHiringEnabled();

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="Volunteer — Kenworthy"
        description="Volunteer at the historic Kenworthy Performing Arts Centre in Moscow, Idaho — ushering, concessions, box office, clean-up days, and committees. 16 and older."
        path="/volunteer"
      />
      <SiteCopyPage page={VOLUNTEER_COPY} shared={VOLUNTEERING_COPY}>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-accent/20">
        <div className="absolute inset-0">
          <CopyImage
            k="hero.photo"
            original={{ src: imgToday, alt: '', width: 1280, height: 800 }}
            className="w-full h-full object-cover opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/50 via-background/75 to-background" />
        </div>
        <div className="relative container py-16 md:py-24 max-w-4xl">
          <Copy k="hero.eyebrow" as="p" className="font-display uppercase tracking-[0.3em] text-sm text-primary mb-4" />
          <Copy k="hero.heading" as="h1" className="font-display uppercase text-4xl md:text-6xl leading-tight text-foreground" />
          <Copy k="hero.intro" as="p" className="font-serif italic text-lg md:text-xl text-muted-foreground mt-6 max-w-3xl" />
        </div>
      </section>

      {/* What volunteers do */}
      <section className="container py-16 max-w-4xl">
        <h2 className="font-display uppercase text-2xl md:text-3xl mb-2 flex items-center gap-2">
          <HeartHandshake className="h-6 w-6 text-primary" /> <Copy k="duties.heading" className="flex-1" />
        </h2>
        <Copy k="duties.lead" as="p" className="font-serif text-lg text-foreground mt-4" />
        <Copy k="duties.intro" as="p" className="font-serif text-muted-foreground mt-3 leading-relaxed" />
        <CopyList
          k="duties"
          from={VOLUNTEERING_COPY}
          className="mt-6 space-y-3"
          renderItem={(duty, i) => (
            <li key={i} className="flex gap-3 font-serif text-foreground leading-relaxed">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              <span>{duty.text}</span>
            </li>
          )}
        />
      </section>

      {/* Shifts and eligibility */}
      <section className="border-y border-accent/20 bg-card/40">
        <div className="container py-16 max-w-4xl">
          <Copy k="shifts.heading" as="h2" className="font-display uppercase text-2xl md:text-3xl mb-6" />
          <Copy k="shifts.body" as="p" className="font-serif text-muted-foreground leading-relaxed" />
        </div>
      </section>

      {/* Sign up */}
      <section className="container py-16 max-w-4xl">
        <Copy k="signup.heading" as="h2" className="font-display uppercase text-2xl md:text-3xl mb-4" />
        <SignUpText />
        <p className="font-display uppercase tracking-[0.15em] text-xs text-accent mt-6">
          <Copy k="coordinator.name" from={VOLUNTEERING_COPY} /> — <Copy k="coordinator.title" from={VOLUNTEERING_COPY} />
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <CoordinatorButtons />
          {/* /hiring redirects here when the toggle is off, so without this
              guard the button would send the reader back to the page they are
              already on.

              Gated on `!hiringLoading` as well, unlike the two nav menus: those
              sit inside a closed dropdown and have always resolved by the time
              anyone opens them, but this button is on screen at first paint.
              The hook's optimistic default would show it and then take it away,
              and a control that appears a beat late is far less jarring than
              one that vanishes under the cursor. */}
          {!hiringLoading && hiringEnabled && (
            <Button asChild size="lg" variant="outline">
              <Link to="/hiring">See all openings</Link>
            </Button>
          )}
        </div>
      </section>
      </SiteCopyPage>
    </div>
  );
}

/** The sign-up sentence, with the coordinator's name (shared copy) put in. */
function SignUpText() {
  const name = useCopy('coordinator.name', VOLUNTEERING_COPY);
  return <Copy k="signup.body" as="p" className="font-serif text-muted-foreground leading-relaxed" vars={{ name }} />;
}
