import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { fetchAllRows, fetchAllRowsProgressively } from '@/lib/fetchAllRows';
import type { FilmDetails } from '@/lib/archiveFilms';
import { FilmArchiveTable } from '@/components/history/FilmArchiveTable';
import { Film, Building2, Sparkles, Hammer, Star, Users, Ticket } from 'lucide-react';
import { SEO } from '@/components/SEO';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { Copy } from '@/components/siteCopy/Copy';
import { CopyImage } from '@/components/siteCopy/CopyImage';
import { HISTORY_COPY } from '@/content/copy/history';
import { HistorySearch, type HistorySearchResult } from '@/components/history/HistorySearch';
import {
  CENTENNIAL_TICKET_COLUMNS,
  CentennialTicketFrame,
  FRAME_VISIBLE_INSET,
  ticketFromRow,
  timelineRows,
  type CentennialTicket,
  type CentennialTicketRow,
} from '@/components/history/CentennialTicket';

import imgToday from '@/assets/optimized/history/kenworthy-today-marquee-night.webp';

/** Films listed inline on a timeline card before deferring to the full table. */
const BADGE_CAP = 24;

type Milestone = {
  id: string;
  year: number;
  category: string;
  title: string;
  description: string | null;
  image_url: string | null;
  source_url: string | null;
};

type ArchiveRow = {
  id: string;
  year: number;
  screening_date: string | null;
  film_title_display: string;
  film_year: number | null;
  matched_movie_id: string | null;
  /** This screening's archival showing; its /showing/:id page is the listing. */
  showing_id: string | null;
};

/**
 * Where an archive screening links. Its own archival showing when it has one;
 * otherwise (the import left it to one of our own showings of the film) that
 * film's latest showing with us.
 */
function screeningHref(r: ArchiveRow, ownShowing: Map<string, string>): string | null {
  const id = r.showing_id ?? (r.matched_movie_id ? ownShowing.get(r.matched_movie_id) : undefined);
  return id ? `/showing/${id}` : null;
}

// Every milestone is a row of kenworthy_history, edited from Admin › Pages ›
// History. They used to be a SEED array here, merged with the table, which left
// the 26 milestones anyone could see uneditable; 20261113214659 moved them
// into the table, photos to public/images/history/. Real archival photos only
// (KPAC, kenworthy.org, historic postcards of downtown Moscow) — never
// AI-generated imagery.

function categoryIcon(category: string) {
  switch (category) {
    case 'renovation':
      return Hammer;
    case 'closure':
    case 'reopening':
      return Building2;
    case 'community':
      return Users;
    case 'programming':
      return Film;
    case 'milestone':
      return Star;
    default:
      return Sparkles;
  }
}

/** Fades a timeline row up the first time it scrolls into view. */
function useReveal() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setVisible(true);
            io.disconnect();
          }
        });
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const rowClass = `relative md:grid md:grid-cols-[1fr_auto_1fr] md:gap-8 md:items-center scroll-mt-24 transition-all duration-700 ease-out ${
    visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
  }`;
  return { ref, rowClass };
}

/** The year marker on the spine (desktop). */
function SpineMarker({ year, Icon }: { year: number; Icon: typeof Star }) {
  return (
    <div className="hidden md:flex flex-col items-center relative">
      <div className="flex flex-col items-center">
        <div className="rounded-full bg-background border-2 border-accent shadow-[0_0_24px_hsl(var(--accent)/0.4)] w-14 h-14 flex items-center justify-center">
          <Icon className="h-5 w-5 text-accent" />
        </div>
        <div className="font-display text-2xl text-accent mt-2 tracking-wide">{year}</div>
      </div>
    </div>
  );
}

/** The year marker beside the mobile spine. */
function MobileMarker({ year, Icon }: { year: number; Icon: typeof Star }) {
  return (
    <>
      <div className="absolute left-3 top-2 rounded-full bg-background border-2 border-accent w-7 h-7 flex items-center justify-center">
        <Icon className="h-3.5 w-3.5 text-accent" />
      </div>
      <div className="font-display text-lg text-accent mb-2">{year}</div>
    </>
  );
}

/** What a ticket row needs to show its year's films. */
type ScreeningsProps = {
  screeningsByYear: Map<number, ArchiveRow[]>;
  ownShowing: Map<string, string>;
  onSeeMore: (year: number) => void;
};

/**
 * A Centennial Series ticket's row: the ticket on its side of the spine and,
 * across from it, the films the Kenworthy showed in its printed year.
 *
 * "On screen that year" used to sit on every milestone card. It belongs to the
 * ticket rows now (Tom, 9 Dec 2026), and a ticket never shares a row with a
 * milestone, so the far side is free for the list (see timelineRows). Every
 * year's films are still in the full table below the timeline. On a phone
 * there is one column, so the list follows the ticket.
 */
function TicketItem({
  year,
  ticket,
  side,
  screeningsByYear,
  ownShowing,
  onSeeMore,
}: { year: number; ticket: CentennialTicket; side: 'left' | 'right' } & ScreeningsProps) {
  const { ref, rowClass } = useReveal();
  const isLeft = side === 'left';
  const films = (align: 'left' | 'right', fill: boolean, className = '') => (
    <OnScreenThatYear
      year={year}
      screenings={screeningsByYear.get(year) ?? []}
      ownShowing={ownShowing}
      align={align}
      onSeeMore={onSeeMore}
      className={className}
      fill={fill}
    />
  );
  // Desktop: the films column stretches to the row's height, which the ticket
  // frame sets, and the box spans the frame's visible gold, top to bottom
  // (absolute, so a long list cannot make the row taller than the ticket).
  const filmsColumn = (align: 'left' | 'right') => (
    <div className="hidden md:block relative self-stretch">
      <div className="absolute inset-x-0" style={FRAME_VISIBLE_INSET}>
        {films(align, true)}
      </div>
    </div>
  );
  return (
    <div ref={ref} id={`ticket-${year}`} className={rowClass}>
      {isLeft ? (
        <div className="hidden md:block">
          <CentennialTicketFrame ticket={ticket} className="max-w-[26rem] ml-auto" />
        </div>
      ) : (
        filmsColumn('right')
      )}
      <SpineMarker year={year} Icon={Ticket} />
      {isLeft ? (
        filmsColumn('left')
      ) : (
        <div className="hidden md:block">
          <CentennialTicketFrame ticket={ticket} className="max-w-[26rem]" />
        </div>
      )}
      <div className="md:hidden pl-10 relative pb-2">
        <MobileMarker year={year} Icon={Ticket} />
        <CentennialTicketFrame ticket={ticket} className="max-w-[20rem] mx-auto" />
        {films('left', false, 'mt-4')}
      </div>
    </div>
  );
}

function TimelineItem({ milestone, side }: { milestone: Milestone; side: 'left' | 'right' }) {
  const { ref, rowClass } = useReveal();
  const Icon = categoryIcon(milestone.category);
  const isLeft = side === 'left';

  return (
    <div ref={ref} id={`milestone-${milestone.id}`} className={rowClass}>
      {/* Left column */}
      <div className={`hidden md:block ${isLeft ? '' : 'md:invisible'}`}>
        {isLeft && <ItemCard milestone={milestone} align="right" />}
      </div>

      {/* Center spine + year marker */}
      <SpineMarker year={milestone.year} Icon={Icon} />

      {/* Right column */}
      <div className={`hidden md:block ${isLeft ? 'md:invisible' : ''}`}>
        {!isLeft && <ItemCard milestone={milestone} align="left" />}
      </div>

      {/* Mobile single column */}
      <div className="md:hidden pl-10 relative pb-2">
        <MobileMarker year={milestone.year} Icon={Icon} />
        <ItemCard milestone={milestone} align="left" />
      </div>
    </div>
  );
}

function ItemCard({ milestone, align }: { milestone: Milestone; align: 'left' | 'right' }) {
  return (
    <div
      className={`glass border border-border/60 rounded-lg overflow-hidden hover:border-accent/50 transition-colors ${
        align === 'right' ? 'md:text-right' : ''
      }`}
    >
      {milestone.image_url && (
        <div className="aspect-[16/9] w-full overflow-hidden bg-secondary/40">
          <img
            src={milestone.image_url}
            alt={milestone.title}
            loading="lazy"
            width={1280}
            height={720}
            className="w-full h-full object-cover transition-transform duration-[1200ms] hover:scale-105"
          />
        </div>
      )}
      <div className="p-5">
        <div
          className={`flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-primary font-display ${
            align === 'right' ? 'md:justify-end' : ''
          }`}
        >
          <span>{milestone.category}</span>
        </div>
        <h2 className="font-display text-2xl mt-2 leading-tight">{milestone.title}</h2>
        {milestone.description && (
          <p className="font-serif text-muted-foreground mt-3 leading-relaxed">
            {milestone.description}
          </p>
        )}
      </div>
    </div>
  );
}

/** The films the Kenworthy showed in `year`, as links; the overflow goes to the full table. */
function OnScreenThatYear({
  year,
  screenings,
  ownShowing,
  align,
  onSeeMore,
  className = '',
  fill = false,
}: {
  year: number;
  screenings: ArchiveRow[];
  ownShowing: Map<string, string>;
  align: 'left' | 'right';
  onSeeMore: (year: number) => void;
  className?: string;
  /**
   * Fill the parent's height (the ticket row on desktop, so the box is as
   * tall as the ticket frame) with as many films as fit, and pin "+N more" to
   * the bottom of the box. Without it (phones), the first BADGE_CAP show.
   */
  fill?: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  // How many films fit in the box; null while measuring with all of them laid out.
  const [fit, setFit] = useState<number | null>(null);
  const lastHeight = useRef(0);

  // Films wrap left to right in order, so hiding the ones after the first that
  // overflows never moves the ones before it. Lay them all out, count how many
  // sit wholly inside the list area, and hide the rest.
  useLayoutEffect(() => {
    if (!fill || fit !== null) return;
    const list = listRef.current;
    if (!list) return;
    const limit = list.clientHeight;
    const items = list.querySelectorAll<HTMLElement>('[data-film]');
    let n = 0;
    while (n < items.length && items[n].offsetTop + items[n].offsetHeight <= limit) n++;
    lastHeight.current = limit;
    setFit(n);
  }, [fill, fit, screenings]);

  // The box takes the ticket's height, which changes with the window width:
  // measure again when the list area changes size.
  useEffect(() => {
    if (!fill) return;
    const list = listRef.current;
    if (!list) return;
    const ro = new ResizeObserver(() => {
      if (Math.abs(list.clientHeight - lastHeight.current) > 1) setFit(null);
    });
    ro.observe(list);
    return () => ro.disconnect();
  }, [fill]);

  // New films (the archive loads after the page) need a fresh measurement too.
  useEffect(() => {
    if (fill) setFit(null);
  }, [fill, screenings]);

  if (screenings.length === 0) return null;
  const shown = fill ? (fit ?? screenings.length) : Math.min(BADGE_CAP, screenings.length);
  const more = screenings.length - shown;
  const justify = align === 'right' ? 'md:justify-end' : '';

  const moreButton = (
    <button
      type="button"
      onClick={() => onSeeMore(year)}
      className="text-xs text-muted-foreground hover:text-accent underline-offset-2 hover:underline self-center"
    >
      +{more.toLocaleString()} more
    </button>
  );

  return (
    <div
      className={`glass border border-border/60 rounded-lg p-4 ${fill ? 'h-full flex flex-col' : ''} ${
        align === 'right' ? 'md:text-right' : ''
      } ${className}`}
    >
      <div className={`flex items-center gap-2 text-xs uppercase tracking-wide text-primary font-display mb-2 ${justify}`}>
        <Film className="h-3.5 w-3.5" />
        <Copy k="timeline.on_screen" />
      </div>
      <div
        ref={listRef}
        className={`relative flex flex-wrap content-start gap-1.5 ${fill ? 'flex-1 min-h-0 overflow-hidden' : ''} ${justify}`}
      >
        {(fill ? screenings : screenings.slice(0, BADGE_CAP)).map((r, i) => {
          const label = `${r.film_title_display}${r.film_year ? ` (${r.film_year})` : ''}`;
          const href = screeningHref(r, ownShowing);
          const hidden = i >= shown ? 'hidden' : '';
          return href ? (
            <Link
              key={r.id}
              to={href}
              data-film
              className={`rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${hidden}`}
            >
              <Badge variant="secondary" className="text-xs font-normal hover:bg-accent hover:text-accent-foreground transition-colors">
                {label}
              </Badge>
            </Link>
          ) : (
            <Badge key={r.id} data-film variant="secondary" className={`text-xs font-normal ${hidden}`}>
              {label}
            </Badge>
          );
        })}
        {!fill && more > 0 && moreButton}
      </div>
      {/* Pinned to the bottom of the box. Kept in the layout while measuring,
          so the list area the films are fitted into already allows for it. */}
      {fill && (more > 0 || fit === null) && (
        <div className={`flex pt-2 ${justify} ${fit === null ? 'invisible' : ''}`}>{moreButton}</div>
      )}
    </div>
  );
}

const NO_ROWS: ArchiveRow[] = [];

export default function HistoryPage() {
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [tickets, setTickets] = useState<CentennialTicket[]>([]);
  const [archive, setArchive] = useState<ArchiveRow[]>([]);
  const [filmDetails, setFilmDetails] = useState<Map<string, FilmDetails>>(() => new Map());
  const [archiveLoaded, setArchiveLoaded] = useState(false);
  // movie id -> its latest showing of ours, for the films whose every archive
  // screening was left to one of our own showings (no archival page of their own).
  const [ownShowing, setOwnShowing] = useState<Map<string, string>>(() => new Map());
  const [scrollProgress, setScrollProgress] = useState(0);
  const [yearFilter, setYearFilter] = useState<number | null>(null);
  const [tableQuery, setTableQuery] = useState('');
  const timelineRef = useRef<HTMLDivElement>(null);

  // Bumped whenever something asks to jump to the table. Scrolling runs in an effect keyed
  // on this counter so React has committed the new filter/query before we scroll — and a
  // counter (rather than watching the filters) still fires when the values are unchanged.
  const [archiveJump, setArchiveJump] = useState(0);
  const jumpToArchive = () => setArchiveJump((n) => n + 1);

  useEffect(() => {
    if (!archiveJump) return;
    document.getElementById('film-archive')?.scrollIntoView({ behavior: 'smooth' });
  }, [archiveJump]);

  /** "+N more" on a timeline card: narrow the table to that year, then jump to it. */
  const showYearInTable = (year: number) => {
    setYearFilter(year);
    setTableQuery('');
    jumpToArchive();
  };

  const handleSearch = (r: HistorySearchResult) => {
    if (r.kind === 'milestone') {
      document.getElementById(`milestone-${r.id}`)?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (r.kind === 'year') {
      showYearInTable(r.year);
      return;
    }
    // A film title goes to the table, searched — not to a single year, since a film
    // may have played in several.
    setYearFilter(null);
    setTableQuery(r.title);
    jumpToArchive();
  };

  useEffect(() => {
    (async () => {
      // Newest first: the timeline opens on the present and runs back to 1908.
      const m = await supabase
        .from('kenworthy_history')
        .select('id, year, category, title, description, image_url, source_url')
        .order('year', { ascending: false })
        .order('display_order', { ascending: false });
      setMilestones((m.data as Milestone[]) ?? []);
    })();
    (async () => {
      const t = await supabase
        .from('centennial_tickets')
        .select(CENTENNIAL_TICKET_COLUMNS)
        .order('printed_date', { ascending: true });
      setTickets(((t.data as CentennialTicketRow[]) ?? []).map(ticketFromRow));
    })();
    (async () => {
      // ~10,000 rows, which took 11 one-after-another requests (PostgREST caps a
      // response at 1,000 without saying so) before a single film showed. Newest first,
      // because the timeline opens on the present: the first page alone fills the top
      // few years' cards, and the rest arrive together behind it.
      // showings(id) is the archival showing made for the row (one-to-one through
      // showings.historical_screening_id), or null. The generated types predate
      // that FK, so they cannot see the relation; hence the cast.
      type Fetched = Omit<ArchiveRow, 'showing_id'> & { showings: { id: string } | null };
      const toRows = (data: Fetched[]): ArchiveRow[] =>
        data.map(({ showings, ...r }) => ({ ...r, showing_id: showings?.id ?? null }));
      const { data } = await fetchAllRowsProgressively<Fetched>(
        (from, to, withCount) =>
          supabase
            .from('historical_screenings')
            .select('id, year, screening_date, film_title_display, film_year, matched_movie_id, showings(id)', {
              count: withCount ? 'exact' : undefined,
            })
            .eq('venue_name', 'Kenworthy')
            .order('year', { ascending: false })
            .order('id')
            .range(from, to) as any,
        (soFar) => setArchive(toRows(soFar)),
      );
      const rows = toRows(data);
      setArchive(rows);
      setArchiveLoaded(true);

      // Films with no archival page at all (about 140, all films we still list):
      // link them to their latest showing with us instead.
      const linked = new Set(rows.filter((r) => r.showing_id && r.matched_movie_id).map((r) => r.matched_movie_id));
      const orphans = [...new Set(rows.map((r) => r.matched_movie_id).filter((m): m is string => !!m && !linked.has(m)))];
      const own = new Map<string, string>();
      for (let i = 0; i < orphans.length; i += 100) {
        const { data: shows } = await supabase
          .from('showings')
          .select('id, movie_id')
          .in('movie_id', orphans.slice(i, i + 100))
          .eq('is_archival', false)
          .order('start_time', { ascending: false });
        for (const sh of shows ?? []) if (sh.movie_id && !own.has(sh.movie_id)) own.set(sh.movie_id, sh.id);
      }
      setOwnShowing(own);
    })();
    (async () => {
      // Genre / rating / director / cast for the table's search. Only films
      // someone has filled in come back, so this starts small.
      const { data } = await fetchAllRows<FilmDetails & { movie_id: string }>((from, to) =>
        supabase.rpc('archive_film_details').range(from, to),
      );
      setFilmDetails(new Map(data.map((d) => [d.movie_id, d])));
    })();
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const el = timelineRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      const scrolled = Math.min(Math.max(-rect.top, 0), Math.max(total, 1));
      setScrollProgress(total > 0 ? scrolled / total : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // One row per screening date, so a film that ran for a week can appear more than once.
  // Collapse each year to distinct films — otherwise a long run eats the badge cap and
  // the "+N more" count disagrees with the film table, which counts distinct titles.
  //
  // While the archive is still arriving (newest year first), the oldest year received so
  // far may be cut off at a page boundary, so its card waits for the next page.
  const screeningsByYear = useMemo(() => {
    const map = new Map<number, ArchiveRow[]>();
    const seen = new Set<string>();
    const partialYear = archiveLoaded ? null : archive[archive.length - 1]?.year;
    for (const r of archive) {
      if (r.year === partialYear) continue;
      const key = `${r.year}|${r.film_title_display.toLowerCase()}|${r.film_year ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!map.has(r.year)) map.set(r.year, []);
      map.get(r.year)!.push(r);
    }
    return map;
  }, [archive, archiveLoaded]);

  // Milestones plus the Centennial Series tickets, each ticket in its own printed year.
  const rows = useMemo(() => timelineRows(milestones, tickets), [milestones, tickets]);

  // Distinct films for the page-wide search: one entry per title, with the years it played.
  // The search and the film table wait for the whole archive: a part-loaded one would
  // give them wrong screening counts and years.
  const fullArchive = archiveLoaded ? archive : NO_ROWS;
  const filmIndex = useMemo(() => {
    const map = new Map<string, { title: string; filmYear: number | null; years: number[] }>();
    for (const r of fullArchive) {
      const title = r.film_title_display?.trim();
      if (!title) continue;
      const key = `${title.toLowerCase()}|${r.film_year ?? ''}`;
      let e = map.get(key);
      if (!e) {
        e = { title, filmYear: r.film_year, years: [] };
        map.set(key, e);
      }
      if (!e.years.includes(r.year)) e.years.push(r.year);
    }
    const out = [...map.values()];
    for (const e of out) e.years.sort((a, b) => a - b);
    return out;
  }, [fullArchive]);

  return (
    <SiteCopyPage page={HISTORY_COPY}>
    <div className="min-h-screen">
      <SEO
        title="A Century on Main Street | Kenworthy History"
        description="One hundred years of films, renovations, and community at Kenworthy Performing Arts Centre in Moscow, Idaho — told as an animated vertical timeline."
        path="/history"
      />

      {/* Hero */}
      <header className="relative overflow-hidden border-b border-border/40">
        <div className="absolute inset-0">
          <CopyImage
            k="hero.photo"
            original={{ src: imgToday, alt: '', width: 1280, height: 800 }}
            className="w-full h-full object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/70 to-background" />
        </div>
        <div className="relative container max-w-4xl py-20 md:py-28 px-4 text-center">
          <Copy k="hero.eyebrow" as="p" className="text-xs uppercase tracking-[0.4em] text-accent font-display animate-fade-in" />
          <Copy k="hero.heading" as="h1" className="font-display text-5xl md:text-7xl mt-4 animate-fade-in" />
          <HistorySearch milestones={milestones} films={filmIndex} onSelect={handleSearch} />
        </div>
      </header>

      <div className="container max-w-6xl px-4 py-16 md:py-24">
        {/* The spine is bounded by this wrapper, so it runs the length of the
            milestones and stops at the terminus dot. */}
        <div ref={timelineRef} className="relative">
          <div className="hidden md:block absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-px bg-border/60" />
          <div
            className="hidden md:block absolute left-1/2 -translate-x-1/2 top-0 w-px bg-gradient-to-b from-accent via-primary to-accent transition-[height] duration-150"
            style={{ height: `${scrollProgress * 100}%` }}
          />
          {/* Mobile spine */}
          <div className="md:hidden absolute left-[26px] top-0 bottom-0 w-px bg-border/60" />
          <div
            className="md:hidden absolute left-[26px] top-0 w-px bg-gradient-to-b from-accent via-primary to-accent"
            style={{ height: `${scrollProgress * 100}%` }}
          />

          <div className="relative space-y-16 md:space-y-24">
            {rows.map((r, i) => {
              const side = i % 2 === 0 ? 'left' : 'right';
              return r.kind === 'ticket' ? (
                <TicketItem
                  key={`ticket-${r.year}`}
                  year={r.year}
                  ticket={r.ticket}
                  side={side}
                  screeningsByYear={screeningsByYear}
                  ownShowing={ownShowing}
                  onSeeMore={showYearInTable}
                />
              ) : (
                <TimelineItem key={r.milestone.id} milestone={r.milestone} side={side} />
              );
            })}
          </div>

          {/* Terminus — caps the spine where the timeline ends. */}
          <div className="hidden md:block absolute left-1/2 -translate-x-1/2 -bottom-2 w-4 h-4 rounded-full bg-accent shadow-[0_0_24px_hsl(var(--accent)/0.6)]" />
          <div className="md:hidden absolute left-[26px] -translate-x-1/2 -bottom-1.5 w-3 h-3 rounded-full bg-accent" />
        </div>

        <div className="mt-24 pt-12 border-t border-border/40">
          <FilmArchiveTable
            rows={fullArchive}
            filmHref={(f) => {
              const id = f.showingId ?? (f.movieId ? ownShowing.get(f.movieId) : undefined);
              return id ? `/showing/${id}` : null;
            }}
            details={filmDetails}
            intro={<Copy k="archive.intro" />}
            loaded={archiveLoaded}
            yearFilter={yearFilter}
            onClearYearFilter={() => setYearFilter(null)}
            query={tableQuery}
            onQueryChange={setTableQuery}
          />
        </div>
      </div>
    </div>
    </SiteCopyPage>
  );
}
