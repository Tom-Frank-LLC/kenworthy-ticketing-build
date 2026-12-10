import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { SEO } from '@/components/SEO';
import { Briefcase, Mail, Popcorn, Ticket } from 'lucide-react';
import { VOLUNTEERING_COPY } from '@/content/copy/volunteering';
import { CoordinatorButtons } from '@/components/siteCopy/CoordinatorButtons';
import { useHiringEnabled } from '@/hooks/useHiringEnabled';
import { RichText } from '@/components/RichText';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { Copy, CopyList, useCopy } from '@/components/siteCopy/Copy';
import { HIRING_COPY } from '@/content/copy/hiring';

// Ported from kenworthy.org/hiring ("job/volunteer Openings"). The headings and
// paragraphs are site copy (src/content/copy/hiring.ts), editable by admins;
// the volunteer duties list and coordinator details come from lib/volunteering,
// shared with /volunteer. The paid openings are rows in job_postings, edited
// from the Hiring tab of the admin dashboard.

interface JobPosting {
  id: string;
  title: string;
  description: string | null;
}

export default function Hiring() {
  const { enabled, loading: flagLoading } = useHiringEnabled();
  const [postings, setPostings] = useState<JobPosting[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void (supabase as any)
      .from('job_postings')
      .select('id, title, description')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data }: { data: JobPosting[] | null }) => {
        if (alive) setPostings(data ?? []);
      });
    return () => {
      alive = false;
    };
  }, [enabled]);

  // Hold the render until the flag is known. Painting the page and then
  // yanking it is worse than a blank beat, and redirecting on the optimistic
  // default would bounce visitors off a page that is in fact open.
  if (flagLoading) {
    return <div className="min-h-screen bg-background" aria-busy="true" />;
  }

  // Toggle off: the page is not public. /volunteer rather than a 404 because
  // the coordinator's contact details have to stay reachable either way, and
  // that page carries the same block — plus every inbound link to /hiring
  // still lands somewhere that answers "how do I get involved?".
  if (!enabled) {
    return <Navigate to="/volunteer" replace />;
  }

  return (
    <SiteCopyPage page={HIRING_COPY} shared={VOLUNTEERING_COPY}>
    <div className="min-h-screen bg-background">
      <SEO
        title="Job Opportunities — Kenworthy"
        description="Staff and volunteer openings at Kenworthy Performing Arts Centre in Moscow, Idaho. Concessions, box office, clean-up, and special events — 16 and older."
        path="/hiring"
      />

      {/* Hero */}
      <section className="border-b border-accent/20 bg-card/40">
        <div className="container py-16 md:py-24 max-w-4xl">
          <Copy k="hero.eyebrow" as="p" className="font-display uppercase tracking-[0.3em] text-sm text-primary mb-4" />
          <Copy k="hero.heading" as="h1" className="font-display uppercase text-4xl md:text-6xl leading-tight text-foreground" />
          <Copy k="hero.intro" as="p" className="font-serif italic text-lg md:text-xl text-muted-foreground mt-6 max-w-3xl" />
        </div>
      </section>

      {/* Paid openings, admin-managed */}
      {postings.length > 0 && (
        <section className="container py-16 max-w-4xl">
          <h2 className="font-display uppercase text-2xl md:text-3xl mb-2 flex items-center gap-2">
            <Briefcase className="h-6 w-6 text-primary" /> <Copy k="openings.heading" />
          </h2>
          <div className="mt-8 space-y-6">
            {postings.map((job) => (
              <article
                key={job.id}
                className="rounded-lg border border-accent/20 bg-card/40 p-6 md:p-8"
              >
                <h3 className="font-display uppercase text-xl md:text-2xl text-foreground">
                  {job.title}
                </h3>
                <RichText
                  html={job.description}
                  className="font-serif text-muted-foreground mt-3 leading-relaxed"
                />
                <ApplyByEmail jobTitle={job.title} />
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Volunteer positions */}
      <section className="container py-16 max-w-4xl">
        <h2 className="font-display uppercase text-2xl md:text-3xl mb-2 flex items-center gap-2">
          <Popcorn className="h-6 w-6 text-primary" /> <Copy k="volunteer.heading" />
        </h2>
        <Copy k="volunteer.lead" as="p" className="font-serif text-lg text-foreground mt-4" />
        <Copy k="volunteer.intro" as="p" className="font-serif text-muted-foreground mt-3 leading-relaxed" />

        <Copy k="volunteer.duties_heading" as="h3" className="font-display uppercase tracking-[0.15em] text-sm text-accent mt-8 mb-3" />
        <CopyList
          k="duties"
          from={VOLUNTEERING_COPY}
          className="space-y-3"
          renderItem={(duty, i) => (
            <li key={i} className="flex gap-3 font-serif text-foreground leading-relaxed">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              <span>{duty.text}</span>
            </li>
          )}
        />

        <Copy k="volunteer.shifts" as="p" className="font-serif text-muted-foreground mt-6 leading-relaxed" />
      </section>

      {/* Contact */}
      <section className="border-y border-accent/20 bg-card/40">
        <div className="container py-16 max-w-4xl">
          <Copy k="contact.heading" as="h2" className="font-display uppercase text-2xl md:text-3xl mb-4" />
          <p className="font-serif text-lg text-foreground">
            <Copy k="coordinator.name" from={VOLUNTEERING_COPY} /> — <Copy k="coordinator.title" from={VOLUNTEERING_COPY} />
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <CoordinatorButtons />
            <Button asChild size="lg" variant="outline">
              <Link to="/volunteer">
                <Ticket className="h-4 w-4 mr-2" /> More about volunteering
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="container py-12 max-w-4xl">
        {postings.length === 0 ? (
          <Copy k="closing.no_openings" as="p" className="font-serif italic text-muted-foreground" />
        ) : (
          <Copy k="closing.end" as="p" className="font-serif italic text-muted-foreground" />
        )}
      </section>
    </div>
    </SiteCopyPage>
  );
}

/** Applications go to the volunteer coordinator's address (shared site copy). */
function ApplyByEmail({ jobTitle }: { jobTitle: string }) {
  const email = useCopy('coordinator.email', VOLUNTEERING_COPY).trim();
  return (
    <Button asChild className="mt-6">
      <a href={`mailto:${email}?subject=${encodeURIComponent(`Application: ${jobTitle}`)}`}>
        <Mail className="h-4 w-4 mr-2" /> Apply by email
      </a>
    </Button>
  );
}
