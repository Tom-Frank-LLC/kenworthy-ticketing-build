import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { SEO } from '@/components/SEO';
import { ProductionMedia } from '@/components/ProductionMedia';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ChevronLeft, ChevronRight, Download, FileText, PlayCircle, Ticket } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GREEN_CTA } from '@/lib/greenCta';
import { passImageUrl } from '@/lib/passImage';
import { formatShowtime } from '@/lib/datetime';
import { isPast } from '@/lib/purchasable';
import { useIsSplitLayout } from '@/hooks/use-mobile';
import {
  FESTIVAL_SLUG,
  chooseHeroYear,
  describeYear,
  groupProgramsByYear,
  newestYearWith,
  selectFestivalLineup,
  slidePath,
  stripLeadingShowtime,
  type FestivalProgram,
  type FestivalSettings,
  type FestivalYear,
} from '@/lib/festival';
import { RichText } from '@/components/RichText';
import { toMetaDescription } from '@/lib/richText';
import { PosterImage } from '@/components/PosterImage';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { Copy } from '@/components/siteCopy/Copy';
import { SILENT_FILM_FESTIVAL_COPY } from '@/content/copy/silent-film-festival';

/**
 * The Silent Film Festival's own page.
 *
 * Three sections that fail independently, which is the whole design constraint:
 * on the day this ships the archive is empty, the pass type does not exist in
 * film_pass_types yet, and only the screenings are real. Each section therefore
 * renders its own empty state and none of them can take the page down.
 *
 * The screenings are deliberately redundant with the calendar. A patron who
 * arrives looking for the festival should not have to reconstruct it out of a
 * month view, and the lineup here is not a second copy of that listing — it is
 * derived from pass_type_showings, so what the page advertises and what the
 * pass actually admits to are the same rows by construction.
 *
 * The pass is sold on /film-pass/:id, not here. It is an ordinary row in
 * film_pass_types, so that page renders it with no code that knows about
 * festivals; this page just links across to it. Rebuilding the Square card
 * form here would fork a working checkout to save one click.
 */

// ---------------------------------------------------------------------------
// LAST-RESORT COPY. The festival's name and standing description live in the
// `festivals` table now and are edited from Pages → Festival Programs; these
// are what the page shows until that row has loaded, or if it is missing.
// The seed migration wrote the same words, so a reader never sees a swap.
// The page's own headings and standing lines ("This Year", "Past Programs",
// the empty states) are site copy: src/content/copy/silent-film-festival.ts.
// ---------------------------------------------------------------------------
const DEFAULT_SETTINGS: FestivalSettings = {
  name: 'Kenworthy Silent Film Festival',
  about:
    '<p>Silent cinema as it was meant to be seen — on a big screen, in a full room, ' +
    'with live music. Each night pairs a restored classic with an original score ' +
    'performed in the auditorium.</p>',
  betweenSeasons: false,
  offSeasonNote: null,
};
// ---------------------------------------------------------------------------

interface Production {
  title: string;
  description?: string | null;
  poster_url?: string | null;
  duration_minutes?: number | null;
}

interface Screening {
  id: string;
  start_time: string;
  is_active: boolean | null;
  no_ticket_required: boolean | null;
  manually_sold_out: boolean | null;
  movies: Production | null;
  events: Production | null;
  live_performances: Production | null;
}

interface FestivalPass {
  id: string;
  name: string;
  price: number;
  initial_balance: number;
  redemption_price: number;
  image_path: string | null;
}

const publicUrl = (path: string) =>
  supabase.storage.from('festival-programs').getPublicUrl(path).data.publicUrl;

const thumbUrl = (path: string, width: number) =>
  supabase.storage.from('festival-programs').getPublicUrl(path, {
    // `resize: 'contain'` is not decoration. Supabase defaults to 'cover', and
    // cover given only a width does not scale the image — it squashes it to
    // that width and keeps the original height. A 1980x3060 page came back
    // 1400x3060, so every programme rendered horizontally compressed.
    transform: { width, resize: 'contain', quality: 70 },
  }).data.publicUrl;

/** Widths the site's other heroes are cut at — see heroSrcSet. */
const HERO_WIDTHS = [768, 1280, 1920] as const;

/**
 * The hero at the three widths CalendarHero, RentalsHero and Backstage ship,
 * so a phone pulls a 768px copy. Those bundle their variants; this photograph
 * is uploaded per year, so the render endpoint cuts the widths on request —
 * the same move Backstage makes for the same reason.
 */
const heroSrcSet = (path: string) =>
  HERO_WIDTHS.map(w => `${thumbUrl(path, w)} ${w}w`).join(', ');

/** What a slide is actually fetched at. Kept here so preloading asks for the
 *  identical URL the <img> will ask for — a different width is a different
 *  object and the preload would warm the wrong one. */
const SLIDE_WIDTH = 1400;

/** A screening's production, whichever of the three tables it lives in. */
function productionOf(screening: Screening): Production | null {
  return screening.movies ?? screening.events ?? screening.live_performances ?? null;
}

/**
 * A year's programme, one page at a time.
 *
 * Images rather than an embedded PDF, and that is the whole point. The
 * browser's PDF viewer arrives with a toolbar offering to rotate, annotate,
 * download and summarise, none of which belongs on a scanned programme, and it
 * cannot be reliably suppressed — `#toolbar=0` is an Adobe convention Chrome
 * happens to honour and Firefox ignores. A slideshow of images has no controls
 * except the ones written here, so it is read-only because of what it is rather
 * than because something was hidden.
 *
 * Declared at module scope, not inside the page component. A component defined
 * inside another is a new function on every parent render, which React reads as
 * a different component type — it unmounts the old tree and mounts a fresh one,
 * so the slideshow would silently lose its page and reload its image any time
 * anything else on the page changed.
 */
function YearSlideshow({ entry }: { entry: FestivalYear }) {
  const [page, setPage] = useState(0);
  // The pane shows one thing at a time. A trailer permanently pinned above the
  // pages pushed the programme down on every year that had one, for a video
  // most readers will watch once; as a toggle it costs a click and no space.
  const [showTrailer, setShowTrailer] = useState(false);
  const total = entry.pages.length;

  // A new year opens at its cover, not at whatever page the last one reached —
  // and on the programme, not on whatever the last year was left showing.
  useEffect(() => { setPage(0); setShowTrailer(false); }, [entry.year]);

  const index = Math.min(page, Math.max(0, total - 1));

  // Warm the neighbours. Without this every click blanked the pane while the
  // next scan downloaded, which reads as the page reloading rather than as a
  // page turning. Browser cache does the rest: by the time the src changes the
  // bytes are already there, so the swap is immediate.
  useEffect(() => {
    if (total === 0) return;
    for (const offset of [1, -1]) {
      const neighbour = entry.pages[index + offset];
      const path = neighbour ? slidePath(neighbour) : null;
      if (path) {
        const img = new Image();
        img.src = thumbUrl(path, SLIDE_WIDTH);
      }
    }
  }, [entry, index, total]);

  const currentPage = total > 0 ? entry.pages[index] : null;
  // A booklet standing in as the only slide draws from its cover, not from the
  // PDF — see slidePath. No drawable image means the empty state, not a broken
  // <img>.
  const currentSrc = currentPage ? slidePath(currentPage) : null;
  const current = currentSrc ? currentPage : null;
  const go = (delta: number) =>
    setPage(p => Math.min(total - 1, Math.max(0, p + delta)));

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        {/* A year with no scanned pages still has a booklet to hand over, so
            the footer below is outside this branch rather than inside it.
            Returning early here is what made the one programme in production
            unreachable: the message replaced the download alongside it. */}
        {showTrailer && entry.trailerUrl ? (
          <div className="bg-background">
            <ProductionMedia
              title={`Silent Film Festival ${entry.year}`}
              type="event"
              trailerUrl={entry.trailerUrl}
              fallback="none"
            />
          </div>
        ) : !current ? (
          <div className="h-[60vh] lg:h-[72vh] flex flex-col items-center justify-center text-center px-6">
            <FileText className="h-10 w-10 mb-3 text-muted-foreground opacity-50" aria-hidden="true" />
            <Copy k="programme.not_scanned" as="p" className="font-serif text-muted-foreground" />
            {entry.booklet && (
              <Copy k="programme.booklet_below" as="p" className="font-serif text-sm text-muted-foreground mt-2" />
            )}
          </div>
        ) : (
        <div
          className="relative bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          role="group"
          aria-roledescription="carousel"
          aria-label={`${entry.year} Silent Film Festival programme`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
          }}
        >
          {/* The box keeps its height whatever the page is doing. Sizing to the
              image instead let the pane collapse for the moment between one
              scan going and the next arriving, and a pane that jumps is the
              other half of why this looked like a reload. */}
          <div className="h-[60vh] lg:h-[72vh] flex items-center justify-center">
            <img
              /* Deliberately no key: a key per page throws the element away and
                 builds a new one, so the browser starts from nothing every
                 click. Reusing one <img> and changing src lets a preloaded page
                 appear at once. */
              src={thumbUrl(currentSrc!, SLIDE_WIDTH)}
              alt={`Page ${index + 1} of the ${entry.year} Silent Film Festival programme`}
              /* The slide is the content, not something below the fold. */
              loading="eager"
              decoding="async"
              className="max-h-full max-w-full object-contain"
            />
          </div>

          {total > 1 && (
            <>
              <button
                type="button"
                onClick={() => go(-1)}
                disabled={index === 0}
                aria-label="Previous page"
                className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 border border-border p-2 text-foreground disabled:opacity-30 disabled:cursor-not-allowed hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                disabled={index >= total - 1}
                aria-label="Next page"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 border border-border p-2 text-foreground disabled:opacity-30 disabled:cursor-not-allowed hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
        )}

        <div className="flex items-center justify-between gap-2 p-4 border-t border-border flex-wrap">
          <div className="min-w-0">
            <p className="font-display uppercase tracking-[0.15em] text-xs text-primary">
              {entry.year}
            </p>
            <p className="font-serif text-foreground" aria-live="polite">
              {showTrailer && entry.trailerUrl
                ? 'Trailer'
                : total > 1 ? `Page ${index + 1} of ${total}` : 'Programme'}
            </p>

          </div>
          {/* One pane, two things to put in it. Swapping beats stacking: a
              trailer pinned above the pages pushed the programme down on every
              year that had one, for a video most readers watch once. */}
          {entry.trailerUrl && (
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() => setShowTrailer(v => !v)}
            >
              {showTrailer
                ? <><FileText className="h-4 w-4 mr-1" aria-hidden="true" /> View programme</>
                : <><PlayCircle className="h-4 w-4 mr-1" aria-hidden="true" /> View trailer</>}
            </Button>
          )}
          {entry.booklet && (
            /* The one link that still leaves the page, because saving a file
               is what a new tab is actually for. */
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <a
                href={publicUrl(entry.booklet.file_path)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download className="h-4 w-4 mr-1" aria-hidden="true" />
                Download PDF
              </a>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function SilentFilmFestival() {
  const [pass, setPass] = useState<FestivalPass | null>(null);
  const [screenings, setScreenings] = useState<Screening[]>([]);
  const [programs, setPrograms] = useState<FestivalProgram[]>([]);
  const [trailers, setTrailers] = useState<ReadonlyMap<number, string | null>>(new Map());
  const [blurbs, setBlurbs] = useState<ReadonlyMap<number, string | null>>(new Map());
  const [heroImages, setHeroImages] = useState<ReadonlyMap<number, string | null>>(new Map());
  const [settings, setSettings] = useState<FestivalSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  // Which side of the split we are on decides where the slideshow *mounts*,
  // not just where it shows. Rendering both and hiding one with `lg:hidden`
  // put two copies in the DOM, and each one fetched its own page images.
  const isSplitLayout = useIsSplitLayout();

  useEffect(() => {
    let cancelled = false;

    (async () => {
      // The archive does not depend on the pass, so it is fetched alongside
      // rather than after — a festival with no pass configured still has years
      // of programs to show.
      const passQuery = supabase
        .from('film_pass_types')
        .select('id, name, price, initial_balance, redemption_price, image_path')
        .eq('festival_slug', FESTIVAL_SLUG)
        .eq('is_active', true)
        .maybeSingle();

      const programQuery = supabase
        .from('festival_programs')
        .select('id, year, title, file_path, file_type, display_order, thumbnail_path')
        .eq('festival_slug', FESTIVAL_SLUG)
        .eq('is_published', true);

      const yearQuery = supabase
        .from('festival_years')
        .select('year, trailer_url, blurb, hero_image_path')
        .eq('festival_slug', FESTIVAL_SLUG);

      const festivalQuery = supabase
        .from('festivals')
        .select('name, about, between_seasons, off_season_note')
        .eq('slug', FESTIVAL_SLUG)
        .maybeSingle();

      const [{ data: passRow }, { data: programRows }, { data: yearRows }, { data: festivalRow }] =
        await Promise.all([passQuery, programQuery, yearQuery, festivalQuery]);
      if (cancelled) return;

      // A missing row keeps the defaults above; a present one replaces them
      // field by field, so an emptied About still falls back to the constant
      // rather than to a blank header.
      if (festivalRow) {
        setSettings({
          name: festivalRow.name || DEFAULT_SETTINGS.name,
          about: festivalRow.about || null,
          betweenSeasons: festivalRow.between_seasons === true,
          offSeasonNote: festivalRow.off_season_note || null,
        });
      }

      const years = (yearRows ?? []) as Array<{
        year: number; trailer_url: string | null; blurb: string | null;
        hero_image_path: string | null;
      }>;
      setTrailers(new Map(years.map(r => [r.year, r.trailer_url] as const)));
      setBlurbs(new Map(years.map(r => [r.year, r.blurb] as const)));
      setHeroImages(new Map(years.map(r => [r.year, r.hero_image_path] as const)));

      setPass((passRow as FestivalPass) ?? null);
      setPrograms((programRows as FestivalProgram[]) ?? []);

      // The lineup *is* what the pass admits to, so with no pass there is
      // nothing to list — not an error, just a year not set up yet.
      if (passRow?.id) {
        const { data: tagged } = await supabase
          .from('pass_type_showings')
          .select(
            'showings(id, start_time, is_active, no_ticket_required, manually_sold_out, ' +
              'movies(title, description, poster_url, duration_minutes), ' +
              'events(title, description, duration_minutes), ' +
              'live_performances(title, description, duration_minutes))',
          )
          .eq('pass_type_id', passRow.id);

        if (!cancelled) {
          const rows = ((tagged ?? []) as unknown as Array<{ showings: Screening | null }>)
            .map((row) => row.showings)
            .filter((s): s is Screening => !!s && s.is_active !== false);
          setScreenings(rows);
        }
      }

      if (!cancelled) setLoading(false);
    })();

    return () => { cancelled = true; };
  }, []);

  const lineup = useMemo(() => selectFestivalLineup(screenings), [screenings]);
  // One entry per festival rather than one per file: "the 2024 programme" is
  // what a reader came for, not twelve rows called Page N.
  const archive = useMemo(() => {
    const grouped = groupProgramsByYear(programs);
    // A year may have a trailer and no scans yet. Grouping only over programme
    // files would drop that year entirely, so years carrying a trailer are
    // folded in as empty groups; the slideshow then shows its "not scanned
    // yet" state beneath the trailer.
    const seen = new Set(grouped.map(g => g.year));
    const extra = [...trailers.entries()]
      .filter(([year, url]) => url && !seen.has(year))
      .map(([year]) => ({ year, programs: [] as FestivalProgram[] }));
    return [...grouped, ...extra]
      .sort((a, b) => b.year - a.year)
      .map(g => describeYear(g, trailers));
  }, [programs, trailers]);

  // Between seasons there is no year being sold, whatever the pass still has
  // tagged: the switch is the admin saying nothing is on right now.
  const offSeason = settings.betweenSeasons;
  const festivalYear = !offSeason && lineup.length
    ? new Date(lineup[0].start_time).getFullYear()
    : null;

  /**
   * The year the top of the page speaks for, or none. The rule and its
   * reasons are on chooseHeroYear; the short version is the lineup's year,
   * else the newest year with copy, else nothing — and nothing at all while
   * the festival is between seasons, which is what lets a finished year drop
   * into the archive instead of staying featured until next year is written.
   */
  const heroYear = chooseHeroYear({
    lineupYear: festivalYear,
    writtenYears: [...blurbs.entries()]
      .filter(([, v]) => v)
      .map(([y]) => y)
      .concat([...trailers.entries()].filter(([, v]) => v).map(([y]) => y)),
    betweenSeasons: offSeason,
  });

  /** Resolved once, so the grid and the render cannot disagree about it. */
  const heroTrailer = heroYear ? trailers.get(heroYear) ?? null : null;
  // Between seasons there is no year to take the photograph from, so the
  // page wears the most recent festival's — see newestYearWith. A page that
  // opened at its bare title every October read as broken, not as resting.
  const heroImageYear = heroYear ?? (offSeason ? newestYearWith(heroImages) : null);
  const heroImage = heroImageYear != null ? heroImages.get(heroImageYear) ?? null : null;

  /**
   * This year's programme, and the ones before it, kept apart.
   *
   * A year that has not happened yet was appearing under "Past Programs", which
   * is simply untrue and reads as a mistake — the festival is a fortnight away.
   * It gets its own place above them instead. The split is by heroYear rather
   * than by the calendar, so it follows the same year the top of the page is
   * already speaking for.
   */
  const currentEntry = heroYear != null
    ? archive.find(a => a.year === heroYear) ?? null
    : null;
  const pastYears = archive.filter(a => a.year !== currentEntry?.year);

  // The newest PAST festival, so the pane is never an empty box on arrival and
  // never opens on the year that now has its own section above.
  const newestYear = pastYears[0]?.year ?? null;
  useEffect(() => {
    if (selectedYear === null && newestYear !== null) setSelectedYear(newestYear);
  }, [selectedYear, newestYear]);

  const selected = useMemo(
    () => pastYears.find(a => a.year === selectedYear) ?? null,
    [pastYears, selectedYear],
  );

  // The stored page is a ~2000px-wide scan, because a reader who clicks a
  // thumbnail wants a page they can actually read. The grid must not fetch that
  // — thirty of them is tens of megabytes — so the tile asks Supabase's image
  // transform endpoint for a thumbnail off the same object. One stored file
  // serves both sizes; nothing is uploaded twice.


  /**
   * The pass, wherever it ends up. It sits under the trailer when there is
   * one and at the head of This Year when there is not, and defining it once
   * is what stops those two copies drifting into different offers.
   *
   * Present only once someone has created the pass type and marked it with
   * this festival's slug; until then the page simply does not advertise a
   * pass, which beats advertising one that cannot be bought.
   */
  const passCard = pass && !offSeason ? (
          <Card className="mb-8 border-success/40">
            <CardContent className="p-5 md:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
              {pass.image_path ? (
                <img
                  src={passImageUrl(pass.image_path)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="w-16 h-20 shrink-0 rounded object-cover border border-border bg-background"
                />
              ) : (
                <Ticket className="h-8 w-8 text-success shrink-0" aria-hidden="true" />
              )}
              <div className="flex-1 min-w-0">
                <h2 className="font-display uppercase text-xl tracking-[0.1em]">
                  {pass.name}
                </h2>
                <p className="font-serif text-muted-foreground mt-1">
                  ${Number(pass.price).toFixed(2)} — <Copy k="pass.note" />
                </p>
              </div>
              <Button asChild className={cn('h-11 shrink-0', GREEN_CTA)}>
                <Link to={`/film-pass/${pass.id}`}>Get Festival Pass</Link>
              </Button>
            </CardContent>
          </Card>
  ) : null;

  /**
   * The title, and the year it speaks for.
   *
   * Defined once because it appears in one of two places and never both: laid
   * over the foot of the photograph when there is one, and at the top of the
   * header when there is not. Two copies of a page's own <h1> is the kind of
   * duplication that ends with the two disagreeing.
   */
  const titleBlock = (
    <>
      {/* The year as the gold eyebrow, in the slot CalendarHero gives "What's
          on the". Only while a year is being sold: between seasons there is no
          year to name, and the title stands alone. */}
      {festivalYear && (
        <p className="font-display uppercase tracking-[0.3em] text-xs sm:text-sm text-accent drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
          {festivalYear}
        </p>
      )}
      {/* Sizes, leading and shadows are CalendarHero's and Backstage's, so the
          three mastheads read as one family. The shadows are what keep the
          line legible over whichever photograph is uploaded next year. */}
      <h1 className="mt-2 font-display uppercase tracking-wide text-[1.75rem] sm:text-3xl md:text-4xl lg:text-5xl leading-[1] sm:leading-[0.95] text-foreground drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]">
        {settings.name}
      </h1>
    </>
  );

  return (
    <SiteCopyPage page={SILENT_FILM_FESTIVAL_COPY}>
      <SEO
        title={`${settings.name} | Kenworthy Performing Arts Centre`}
        description={toMetaDescription(settings.about ?? DEFAULT_SETTINGS.about)}
        path="/silent-film-festival"
      />

      {/* ------------------------------------------------------ The room */}
      {heroImage || loading ? (
        /* The room, with the festival's name laid over the foot of it. Built
           the way CalendarHero and Backstage are built — full width, the same
           50/56vh band, object-cover fill, bottom-weighted scrim, gold
           hairline and bottom-aligned copy — because heroes built different
           ways drift apart, and this one had: container width, rounded
           corners, its own height and its own scrim.

           It renders while the rows are still loading, as Backstage's does,
           so the photograph fills a band already at its final height instead
           of arriving and shoving the page down. */
        <section
          aria-label={settings.name}
          className="relative overflow-hidden border-b border-accent/25 bg-background min-h-[50vh] lg:min-h-[56vh] flex"
        >
          <div className="absolute inset-0">
            {heroImage && (
              <img
                src={thumbUrl(heroImage, 1280)}
                srcSet={heroSrcSet(heroImage)}
                sizes="100vw"
                /* Decorative: a different photograph each year, uploaded with
                   no alt of its own, and the title over it says what the band
                   is. */
                alt=""
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="h-full w-full object-cover"
                // Derived from the 2026 photograph (4080×3072, 4:3), the one
                // there is. object-cover scales it to the band's width and
                // trims the overflow; the percentage sets where the trim
                // comes from. The screen's top edge sits at ~24% of the frame
                // and the orchestra stands end at ~60%, so the visible slice
                // must start at or above ~22%. That start works out to 41% at
                // 1280×800, 38% at 1920×1080 and 35% at 1568×765 — a wide,
                // short window shows the least of the photograph. 35% is the
                // one value that keeps the whole screen at all three (40% was
                // tried and cut the top of the screen at 1568×765), with dark
                // seats left at the foot for the title. A future photograph
                // composed differently may want its own value.
                style={{ objectPosition: 'center 35%' }}
              />
            )}
            {/* Bottom-weighted, like the calendar's and Backstage's: the lit
                screen sits high and stays nearly clear; the seats fill the
                foot, which is where the title goes. */}
            <div
              aria-hidden
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, hsl(var(--background) / 0.3) 0%, hsl(var(--background) / 0.08) 28%, hsl(var(--background) / 0.4) 62%, hsl(var(--background) / 0.82) 85%, hsl(var(--background) / 0.95) 100%)',
              }}
            />
          </div>

          {/* gold hairline at the very top, like a marquee filament */}
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />

          {/* Bottom-aligned: `mt-auto` on the copy pushes it into the seats.
              Held to the page's own max-w-5xl column so the title lines up
              with the blurb and sections beneath it. */}
          <div className="container mx-auto px-4 max-w-5xl relative w-full flex flex-col py-8 sm:py-10 md:py-12">
            <div className="mt-auto max-w-2xl">{titleBlock}</div>
          </div>
        </section>
      ) : null}

      <div className="container mx-auto px-4 py-10 md:py-16 max-w-5xl">

        <header className="mb-12 md:mb-16">
          {!heroImage && !loading && titleBlock}
          {/* Words and trailer side by side once there is room for both, and only
              then: the two-column grid is conditional on a trailer existing,
              because splitting the row when nothing fills the other half would
              leave the paragraph at half measure beside a void. Without one it
              keeps its full reading width. */}
          <div
            className={cn(
              !heroImage && !loading && 'mt-5',
              // items-start, not items-center: the two are meant to begin on the
              // same line. Centring set the shorter one adrift against the taller,
              // which reads as a misalignment rather than as a choice.
              heroTrailer && 'grid gap-6 lg:gap-10 lg:grid-cols-2 lg:items-start',
            )}
          >
            {/* This year's own words when someone has written them, the standing
                description when nobody has — and always, between seasons, when
                there is no "this year". A year with nothing written about it
                still reads as a finished page rather than as a gap. */}
            <RichText
              html={(heroYear && blurbs.get(heroYear)) || settings.about || DEFAULT_SETTINGS.about!}
              className="font-serif text-lg md:text-xl text-muted-foreground leading-relaxed max-w-2xl lg:order-2"
            />

            {/* Rendered by the block the production drawer and ticketing page
                already use, so a pasted YouTube or Vimeo link behaves here exactly
                as it does everywhere else. */}
            {/* The left column: the trailer, and the pass directly beneath it.
            
                lg:mt-2 is an optical correction, not a gap. Aligning the boxes
                exactly put the video above the first line of text, because a line
                of type carries half its leading above the cap height while a video
                starts at its own edge. Eight pixels is roughly that half-leading at
                this size, and it reads level. */}
            {heroTrailer && (
              <div className="lg:order-1 lg:mt-2 space-y-6">
                <ProductionMedia
                  title={`${settings.name} ${heroYear}`}
                  type="event"
                  trailerUrl={heroTrailer}
                  fallback="none"
                />
                {passCard}
              </div>
            )}
          </div>
        </header>

        {/* ------------------------------------------------- This year */}
        {/* Between seasons there is no "This Year" to head a section with, and
            "the lineup is coming soon" under it would promise a festival nobody
            has announced. The standing line the admin wrote takes the spot —
            or nothing does, if they left it blank. */}
        {offSeason ? (
          settings.offSeasonNote && (
            <section className="mb-14 md:mb-20" aria-label="Next festival">
              <Card>
                <CardContent className="py-10 text-center">
                  <p className="font-serif text-lg text-foreground">
                    {settings.offSeasonNote}
                  </p>
                  <Button asChild variant="outline" className="mt-5">
                    <Link to="/calendar">See what&rsquo;s on now</Link>
                  </Button>
                </CardContent>
              </Card>
            </section>
          )
        ) : (
        <section className="mb-14 md:mb-20" aria-labelledby="this-year">
          <h2
            id="this-year"
            className="font-display uppercase text-2xl md:text-3xl tracking-[0.15em] text-foreground mb-6"
          >
            <Copy k="this_year.heading" />
          </h2>

          {/* Shown here only when the hero has no trailer to sit it under. */}
          {!heroTrailer && passCard}

          {/* The lineup. */}
          {loading ? (
            <p className="font-serif text-muted-foreground py-8">Loading…</p>
          ) : lineup.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Copy k="this_year.coming_soon" as="p" className="font-serif text-lg text-muted-foreground" />
                <Button asChild variant="outline" className="mt-5">
                  <Link to="/calendar">See what&rsquo;s on now</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <ul className="grid gap-4">
              {lineup.map((screening) => {
                const production = productionOf(screening);
                const passed = isPast(screening, production);
                const synopsis = stripLeadingShowtime(production?.description);
                return (
                  <li key={screening.id}>
                    {/* De-emphasised by the frame and the poster, never by a
                        container opacity. `opacity-60` on this Card multiplied
                        every descendant: the showtime fell to 2.6:1 and the
                        synopsis to 3.47:1, both below AA, on the one card whose
                        reader most needs to know what they missed. Even 90%
                        only reaches 4.54:1, so there is no safe setting — the
                        mechanism is wrong, not the number.

                        Opacity moves to the poster, which is decorative
                        (alt=""), and the border mutes. The words stay at full
                        contrast, and the card already says in text that the
                        screening has passed. Production data only: staging has
                        no past festival screenings, so this never appeared
                        until the live check. */}
                    <Card className={passed ? 'border-border/60' : undefined}>
                      <CardContent className="p-4 md:p-5 flex flex-col sm:flex-row gap-4 md:gap-5">
                        {production?.poster_url && (
                          <PosterImage
                            src={production.poster_url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className={cn(
                              'w-full sm:w-24 h-40 sm:h-36 object-cover rounded border border-border shrink-0',
                              passed && 'opacity-60',
                            )}
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-display uppercase tracking-[0.2em] text-xs text-primary">
                            {formatShowtime(screening.start_time, 'EEEE, MMMM d')}
                            {' · '}
                            {formatShowtime(screening.start_time, 'h:mm a')}
                          </p>
                          <h3 className="font-display uppercase text-lg md:text-xl mt-1.5">
                            {production?.title ?? 'Screening'}
                          </h3>
                          {synopsis && (
                            <p className="font-serif text-muted-foreground leading-relaxed mt-2 line-clamp-3">
                              {synopsis}
                            </p>
                          )}
                          <div className="mt-4">
                            {/* The rule is src/lib/purchasable.ts — a screening
                                that has finished keeps its place in the
                                programme but stops offering a seat. */}
                            {passed ? (
                              <Copy k="lineup.passed" as="p" className="font-display uppercase tracking-[0.15em] text-xs text-muted-foreground" />
                            ) : (
                              <Button
                                asChild
                                variant={screening.manually_sold_out ? 'secondary' : 'default'}
                                className={cn('h-11', !screening.manually_sold_out && GREEN_CTA)}
                              >
                                <Link to={`/showing/${screening.id}`}>
                                  {/* A festival can open with a free screening
                                      the pass does not need to cover, and a
                                      popular night can fill before the
                                      programme is even printed. The programme
                                      still links to both — the details are what
                                      the reader came for. */}
                                  {screening.manually_sold_out
                                    ? 'Sold Out'
                                    : screening.no_ticket_required
                                      ? 'Free · Details'
                                      : 'Get Tickets'}
                                </Link>
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        )}

        {/* ------------------------------------ This year's programme */}
        {/* Its own section rather than the top of the archive. A festival a
            fortnight away is not a past programme, and filing it under one
            read as a mistake. */}
        {currentEntry && (currentEntry.pages.length > 0 || currentEntry.booklet) && (
          <section className="mb-14 md:mb-20" aria-labelledby="this-programme">
            <h2
              id="this-programme"
              className="font-display uppercase text-2xl md:text-3xl tracking-[0.15em] text-foreground mb-6"
            >
              <Copy k="programme.heading" />
            </h2>
            <div className="max-w-3xl">
              <YearSlideshow entry={currentEntry} />
            </div>
          </section>
        )}

        {/* --------------------------------------------------- Archive */}
        <section aria-labelledby="archive">
          {/* mb-6 was on the blurb that used to sit under this heading. With
              the blurb gone the heading carries the gap, or "Past Programs"
              butts straight up against the year cards. */}
          <h2
            id="archive"
            className="font-display uppercase text-2xl md:text-3xl tracking-[0.15em] text-foreground mb-6"
          >
            <Copy k="archive.heading" />
          </h2>

          {loading ? (
            <p className="font-serif text-muted-foreground py-8">Loading…</p>
          ) : pastYears.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <FileText className="h-10 w-10 mx-auto mb-3 text-muted-foreground opacity-50" aria-hidden="true" />
                <Copy k="archive.empty" as="p" className="font-serif text-lg text-muted-foreground" />
              </CardContent>
            </Card>
          ) : (
            /* Same instrument the home page uses for showings: a list you pick
               from and a pane that fills in beside it. Below lg the pane moves
               under the selected row instead, because a sticky column with no
               room to sit is just a page you have to scroll past. */
            <div className="grid lg:grid-cols-[1fr_1.8fr] gap-6 lg:gap-10">
              <ul className="min-w-0 space-y-2 lg:max-h-[620px] lg:overflow-y-auto lg:pr-2">
                {pastYears.map((entry) => {
                  const isSelected = selected?.year === entry.year;
                  const cover = entry.coverPath ? thumbUrl(entry.coverPath, 160) : null;
                  return (
                    <li key={entry.year}>
                      <button
                        type="button"
                        onClick={() => setSelectedYear(entry.year)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={cn(
                          'w-full text-left rounded-md border p-3 transition-colors flex items-center gap-3 group',
                          isSelected
                            ? 'border-primary bg-primary/10'
                            : 'border-accent/20 bg-card hover:border-primary/60 hover:bg-primary/5',
                        )}
                      >
                        {cover ? (
                          <img
                            src={cover}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="w-12 h-16 object-cover rounded border border-border shrink-0 bg-background"
                          />
                        ) : (
                          <span className="w-12 h-16 shrink-0 rounded border border-border flex items-center justify-center text-muted-foreground">
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          </span>
                        )}
                        <span className="flex-1 min-w-0">
                          <span
                            className={cn(
                              'block font-display uppercase tracking-[0.15em] text-base',
                              isSelected ? 'text-primary' : 'group-hover:text-primary',
                            )}
                          >
                            {entry.year}
                          </span>
                          <span className="block text-xs uppercase tracking-widest text-muted-foreground mt-0.5">
                            {entry.pages.length > 1 ? `${entry.pages.length} pages` : 'Programme'}
                          </span>
                        </span>
                        <ChevronRight
                          className="h-5 w-5 shrink-0 text-muted-foreground lg:hidden"
                          aria-hidden="true"
                        />
                      </button>

                      {/* Below lg the slideshow belongs with the year that
                          opened it, not in a column that is not there. */}
                      {!isSplitLayout && isSelected && (
                        <div className="mt-3">
                          <YearSlideshow entry={entry} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              {isSplitLayout && selected && (
                <div className="min-w-0 lg:sticky lg:top-4 lg:self-start">
                  <YearSlideshow entry={selected} />
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </SiteCopyPage>
  );
}
