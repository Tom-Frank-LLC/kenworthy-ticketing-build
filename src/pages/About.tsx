import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { SEO } from '@/components/SEO';
import { Building2, Target, Users } from 'lucide-react';
import { publishedStaff, STAFF_BIO_PUBLIC_COLUMNS, type StaffBio } from '@/lib/staffBios';

import imgToday from '@/assets/optimized/history/kenworthy-today-marquee-night.webp';
import { RichText } from '@/components/RichText';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { Copy, CopyList } from '@/components/siteCopy/Copy';
import { CopyImage } from '@/components/siteCopy/CopyImage';
import { ABOUT_COPY } from '@/content/copy/about';

// Copy ported from kenworthy.org/about — mission, goals and board roster. The
// history timeline lives on /history; this page used to preview its first three
// entries and no longer does. The headings, paragraphs and goals are site copy
// (src/content/copy/about.ts), editable by admins; the board roster stays here.

/**
 * Initials for a staff member with no headshot on file.
 *
 * A card with an empty square in a grid of faces reads as a broken image, so
 * the placeholder is deliberate and looks intentional. Bios are publishable
 * without a photo on purpose — waiting on a headshot is not a reason to keep
 * someone off the page.
 */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');
}

export default function About() {
  // The board roster above is copy; staff bios are a table, because they carry
  // photos and paragraphs that staff edit themselves from the admin Staff tab.
  // The section renders nothing at all until someone is flagged for it — the
  // page has to look finished on the day it has no bios, which is today.
  const [staff, setStaff] = useState<StaffBio[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // RLS already hides unpublished and former staff from anon, but the
      // filters are stated here too: a signed-in staff member reading /about
      // gets every row back from the same policy, and would otherwise see
      // drafts on the public page and think they were live.
      const { data, error } = await (supabase as any)
        .from('staff_bios')
        .select(STAFF_BIO_PUBLIC_COLUMNS)
        .eq('display_on_about', true)
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });
      // A failed fetch leaves the section hidden rather than showing an error
      // box on a page that is otherwise static copy.
      if (cancelled || error) return;
      setStaff(publishedStaff(data || []));
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="About — Kenworthy"
        description="The mission, goals, board of directors, and history of Kenworthy Performing Arts Centre — Moscow's historic downtown theatre and cinematic art house."
        path="/about"
      />
      <SiteCopyPage page={ABOUT_COPY}>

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
          <Copy k="hero.mission" as="p" className="font-serif italic text-lg md:text-xl text-muted-foreground mt-6 max-w-3xl" />
        </div>
      </section>

      {/* The building */}
      <section className="container py-16 max-w-4xl">
        <h2 className="font-display uppercase text-2xl md:text-3xl mb-6 flex items-center gap-2">
          <Building2 className="h-6 w-6 text-primary" /> <Copy k="theatre.heading" className="flex-1" />
        </h2>
        <Copy k="theatre.paragraph_1" as="p" className="font-serif text-lg text-muted-foreground leading-relaxed" />
        <Copy k="theatre.paragraph_2" as="p" className="font-serif text-lg text-muted-foreground leading-relaxed mt-4" />
      </section>

      {/* Goals */}
      <section className="border-y border-accent/20 bg-card/40">
        <div className="container py-16 max-w-4xl">
          <h2 className="font-display uppercase text-2xl md:text-3xl mb-6 flex items-center gap-2">
            <Target className="h-6 w-6 text-primary" /> <Copy k="goals.heading" className="flex-1" />
          </h2>
          <CopyList
            k="goals.list"
            className="space-y-4"
            renderItem={(goal, i) => (
              <li key={i} className="flex gap-3 font-serif text-foreground leading-relaxed">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span className="flex-1">{goal.text}</span>
              </li>
            )}
          />
        </div>
      </section>

      {/* Board */}
      <section className="container py-16 max-w-5xl">
        <h2 className="font-display uppercase text-2xl md:text-3xl mb-6 flex items-center gap-2">
          <Users className="h-6 w-6 text-primary" /> <Copy k="board.heading" className="flex-1" />
        </h2>
        <CopyList
          k="board.list"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          renderItem={(member, i) => (
            <li key={i} className="rounded-lg border border-accent/20 bg-card/40 px-5 py-4">
              <p className="font-serif text-foreground">{member.name}</p>
              <p className="font-display uppercase tracking-[0.15em] text-xs text-accent mt-1">{member.title}</p>
            </li>
          )}
        />
      </section>

      {/* Staff — hidden entirely until someone is flagged for the page */}
      {staff.length > 0 && (
        <section className="container pb-16 max-w-5xl">
          <h2 className="font-display uppercase text-2xl md:text-3xl mb-6 flex items-center gap-2">
            <Users className="h-6 w-6 text-primary" /> <Copy k="staff.heading" className="flex-1" />
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {staff.map((member) => (
              <li
                key={member.id}
                className="rounded-lg border border-accent/20 bg-card/40 px-5 py-5"
              >
                {member.headshot_url ? (
                  <img
                    src={member.headshot_url}
                    alt={member.name}
                    loading="lazy"
                    width={96}
                    height={96}
                    className="h-24 w-24 rounded-full object-cover bg-secondary/40"
                  />
                ) : (
                  <div
                    aria-hidden
                    className="h-24 w-24 rounded-full bg-secondary/40 flex items-center justify-center font-display text-2xl text-accent"
                  >
                    {initials(member.name)}
                  </div>
                )}
                <p className="font-serif text-foreground mt-4">{member.name}</p>
                {member.title && (
                  <p className="font-display uppercase tracking-[0.15em] text-xs text-accent mt-1">
                    {member.title}
                  </p>
                )}
                <RichText
                  html={member.bio}
                  className="font-serif text-sm text-muted-foreground leading-relaxed mt-3"
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      </SiteCopyPage>

    </div>
  );
}
