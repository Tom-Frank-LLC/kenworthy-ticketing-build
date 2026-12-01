import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Calendar, Volume2, VolumeX, Film, Sparkles, Music, Ticket } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { GREEN_CTA } from '@/lib/greenCta';
import { canEmbed, resolveTrailer } from '@/lib/trailer';
import { formatShowtime } from '@/lib/datetime';
import { externalTicketLabel, isPast } from '@/lib/purchasable';
import { htmlToPlainText } from '@/lib/richText';
import { safeHttpUrl } from '@/lib/safeUrl';
import { PosterImage } from '@/components/PosterImage';

/** One purchasable date on a production, as the listings render it. */
export interface UpcomingShowing {
  id: string;
  start_time: string;
  ticket_price: number;
  /**
   * `showings.no_ticket_required` — this date is free and open, with nothing
   * issued or reserved. Carried per date rather than per production because a
   * run can mix the two: a paid week with one free community screening in it
   * is the ordinary case, not an exception.
   */
  no_ticket_required?: boolean;
  /**
   * `showings.manually_sold_out` — an admin closed this date to online sales.
   * Per date for the same reason as the flag above: a run sells out one night
   * at a time, and the chip list is exactly where that difference shows.
   */
  manually_sold_out?: boolean;
  /**
   * How long this date runs, already resolved through
   * `resolveDurationMinutes` — the production's runtime, then the default.
   * Showings carry no runtime column of their own.
   *
   * Only `isPast` reads it, and only to stop a long night from vanishing from
   * its own list: without it the rule falls back to DEFAULT_SHOWING_MINUTES,
   * so a three-hour programme that started two hours ago reads as over while
   * it is still selling. Optional because the feed builders do not carry it
   * and 120 minutes is right for almost every date; absent is exactly the
   * behaviour this list had before the field existed.
   */
  duration_minutes?: number | null;
  /**
   * The venue this date plays in, when the caller knows it.
   *
   * Rendered only where it *differs* from the venue named beside the chips
   * (see `currentVenueName`). The house has two rooms — Main Theatre and
   * Backstage — and no run currently splits across them, but a run that did
   * would otherwise offer two rooms as one undifferentiated row of dates.
   */
  venue_name?: string | null;
}

export interface FeedItem {
  id: string;
  productionId: string;
  title: string;
  posterUrl: string | null;
  trailerUrl: string | null;
  startTime: string;          // ISO
  showingId: string | null;   // null when no purchasable showing yet
  /**
   * The production's runtime (film or event), so the listing can tell when a
   * showing has *ended* — it stays listed while it plays, and its buttons go
   * when it is over. Null means none is set: the two-hour default applies.
   */
  durationMinutes?: number | null;
  type: 'movie' | 'event' | 'concert';
  ticketType?: string;        // event_ticket_type, on every production since 20260922203433
  rsvpUrl?: string | null;
  curatorNote?: string | null;
  /**
   * The *production* is the curator's pick — the flag on movies / events /
   * live_performances. True on every showing of that production, because it is
   * a property of the title rather than of any one night.
   */
  isFeatured?: boolean;
  /**
   * This *showing* is the curator's pick — `showings.is_featured`, true for one
   * date only. Independent of `isFeatured`: a 35mm print or a night with a live
   * score is worth singling out whether or not the film itself is flagged, and
   * setting both is a deliberate "see this film, and especially this night".
   */
  isFeaturedShowing?: boolean;
  ticketPrice?: number;
  /**
   * `showings.no_ticket_required` — free, walk in, no ticket issued.
   *
   * Distinct from `ticketPrice === 0`, which is a free showing that still
   * mints a ticket and holds a seat. The listings render "Get Tickets" for
   * that one and "Free · Details" for this one, so they cannot be collapsed.
   */
  noTicketRequired?: boolean;
  /**
   * `showings.manually_sold_out` — this date is closed to online sales.
   *
   * Only the *manual* flag reaches the listings. Capacity sold-out is not
   * here, and deliberately: answering it would mean counting held tickets for
   * every showing on the page, which is a query per card the home page does
   * not make. So a card without this flag is not a promise that seats remain
   * — the showing page and the server still have the final word.
   */
  manuallySoldOut?: boolean;
  /**
   * The other dates this same production plays, soonest first — including this
   * item's own showing.
   *
   * A FeedItem is one *showing*, so a film playing four times is four items
   * that only differ by date. The listings need to say "and also Saturday at
   * 2" without the reader opening anything, and the drawer used to be the only
   * place that knew the set. Attached once by `attachUpcomingShowings` in
   * `useFeed.ts`, the one feed builder both pages share.
   *
   * Optional because a FeedItem constructed anywhere else is still a valid
   * FeedItem; callers treat absent as empty.
   */
  upcomingShowings?: UpcomingShowing[];
  /**
   * This showing is over: history, not something to buy.
   *
   * Only the calendar's history fetch (`useCalendarHistory`) sets it. The
   * shared feed lists nothing that has ended, so every surface built on it can
   * keep treating an item as live. Anything that can render an ended item must
   * render it read-only: no button into the drawer, the preview or checkout.
   */
  ended?: boolean;
}

const TYPE_ICON = {
  movie: Film,
  event: Sparkles,
  concert: Music,
} as const;

const TYPE_LABEL = {
  movie: 'Now Showing',
  event: 'Event',
  concert: 'Live on Stage',
} as const;

export function TrailerFeed({ items, onSelect }: { items: FeedItem[]; onSelect?: (item: FeedItem) => void }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [muted, setMuted] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduceMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduceMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Track which slide is most-visible — only that one autoplays.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        // Pick the entry with the highest intersection ratio.
        let best: IntersectionObserverEntry | null = null;
        for (const e of entries) {
          if (!best || e.intersectionRatio > best.intersectionRatio) best = e;
        }
        if (best && best.intersectionRatio > 0.55) {
          const id = (best.target as HTMLElement).dataset.itemId;
          if (id) setActiveId(id);
        }
      },
      { root, threshold: [0.4, 0.55, 0.7, 0.9] },
    );
    slideRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <div>
          <Film className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="font-serif text-muted-foreground">
            The marquee is dark for the moment. Check back soon for what's coming next.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full">
      {/* Mute toggle, fixed within the rail */}
      <button
        type="button"
        onClick={() => setMuted((m) => !m)}
        className="absolute top-4 right-4 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full bg-background/70 backdrop-blur-md ring-1 ring-border hover:ring-primary transition-colors"
        aria-label={muted ? 'Unmute trailer' : 'Mute trailer'}
      >
        {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5 text-primary" />}
      </button>

      <div
        ref={containerRef}
        className="snap-feed h-full overflow-y-auto"
      >
        {items.map((item) => {
          const Icon = TYPE_ICON[item.type];
          const isActive = item.id === activeId;
          const resolved = resolveTrailer(item.trailerUrl, {
            autoplay: !reduceMotion && isActive,
            muted,
          });
          // Ambient artwork, so a clip that cannot play here (YouTube in the
          // iOS app) is no clip: the slide shows its poster, as with none.
          const trailer = resolved && canEmbed(resolved) ? resolved : null;

          return (
            <div
              key={item.id}
              data-item-id={item.id}
              ref={(el) => {
                if (el) slideRefs.current.set(item.id, el);
                else slideRefs.current.delete(item.id);
              }}
              className="relative w-full overflow-hidden bg-black flex items-center justify-center min-h-[560px] lg:min-h-full lg:h-full"
            >
              {/* Media layer */}
              {/* Blurred backdrop fills the rail edge-to-edge so the
                  contained poster has something to sit against without
                  being stretched. */}
              {!(trailer && !reduceMotion) && (
                <PosterImage
                  src={item.posterUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full object-cover scale-110 blur-2xl opacity-40"
                />
              )}

              <div className="absolute inset-0 z-10 flex items-center justify-center p-4 md:p-6">
                {trailer && !reduceMotion ? (
                  trailer.kind === 'file' ? (
                    <video
                      key={`${item.id}-${isActive}-${muted}`}
                      src={trailer.src}
                      autoPlay={isActive}
                      muted={muted}
                      loop
                      playsInline
                      poster={item.posterUrl ?? undefined}
                      className="h-full w-full object-contain bg-black"
                    />
                  ) : (
                    <div className="w-full max-w-full aspect-video bg-black">
                      <iframe
                        key={`${item.id}-${isActive}-${muted}`}
                        src={trailer.src}
                        title={`${item.title} trailer`}
                        allow="autoplay; encrypted-media; picture-in-picture"
                        allowFullScreen
                        className="h-full w-full pointer-events-none"
                      />
                    </div>
                  )
                ) : (
                  <PosterImage
                    src={item.posterUrl}
                    alt={item.title}
                    className="block h-full w-full object-contain"
                    fallback={
                      <div className="flex h-full w-full items-center justify-center bg-secondary">
                        <Icon className="h-20 w-20 text-muted-foreground" />
                      </div>
                    }
                  />
                )}
              </div>

              {/* Gradient scrim for legibility — stronger at the bottom so the
                  title block always reads cleanly over busy poster art. */}
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/90 via-50% to-black/40 pointer-events-none" />
              <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black via-black/95 to-transparent pointer-events-none" />
              <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 to-transparent pointer-events-none" />

              {/* Top label */}
              <div className="absolute top-4 left-4 z-10 flex items-center gap-2">
                <Badge variant="outline" className="border-accent/60 text-accent bg-black/40 backdrop-blur-sm uppercase tracking-widest text-xs">
                  <Icon className="h-3 w-3 mr-1" /> {TYPE_LABEL[item.type]}
                </Badge>
              </div>

              {/* Content overlay */}
              <div className="absolute inset-x-0 bottom-0 z-10 p-6 md:p-8 text-white">
                {/* Solid scrim directly behind the text for guaranteed legibility */}
                <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/90 to-transparent backdrop-blur-[2px]" />
                <div className="font-serif text-xs uppercase tracking-[0.25em] text-accent mb-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                  {formatShowtime(item.startTime, 'EEEE, MMMM d · h:mm a')}
                </div>
                <h2 className="font-display text-4xl md:text-5xl leading-[0.95] mb-3 drop-shadow-lg">
                  {item.title}
                </h2>
                {item.curatorNote && (
                  <p className="font-serif italic text-white/80 mb-4 max-w-md line-clamp-2">
                    "{htmlToPlainText(item.curatorNote)}"
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {/* A standalone RSVP event carries no real date (useFeed
                      gives it a far-future placeholder), so it is never past.
                      One attached to a showing that has finished has nothing
                      left to RSVP to. */}
                  {item.ticketType === 'rsvp' && safeHttpUrl(item.rsvpUrl) && !isPast({ start_time: item.startTime }, { duration_minutes: item.durationMinutes }) ? (
                    <Button asChild size="lg" className="h-12">
                      <a href={safeHttpUrl(item.rsvpUrl) ?? undefined} target="_blank" rel="noopener noreferrer">
                        <Calendar className="h-4 w-4 mr-1" /> {externalTicketLabel(item.type)}
                      </a>
                    </Button>
                  ) : item.ticketType === 'info_only' ? (
                    <Button
                      size="lg"
                      variant="outline"
                      className="h-12 bg-black/40 border-white/40 text-white hover:bg-white hover:text-black"
                      onClick={() => onSelect?.(item)}
                    >
                      Learn More
                    </Button>
                  ) : item.showingId && !isPast({ start_time: item.startTime }, { duration_minutes: item.durationMinutes }) ? (
                    // The feed drops finished showings when it loads, so this
                    // only bites in a tab left open across an end — the case
                    // that would otherwise sell a finished screening. The rule
                    // is src/lib/purchasable.ts.
                    //
                    // Still a link on a walk-in night, and deliberately: the
                    // showing page is where the time, the venue and the
                    // trailer are, and those are exactly what somebody
                    // deciding whether to turn up needs. What changes is that
                    // it stops claiming to sell anything.
                    // Still a link when the house is full, for the same reason
                    // it is on a walk-in night — but not a green call to
                    // action, because there is no action. The muted treatment
                    // is the point: the reader should be able to tell before
                    // clicking.
                    item.manuallySoldOut ? (
                      <Button
                        asChild
                        size="lg"
                        variant="outline"
                        className="h-12 bg-black/40 border-white/40 text-white hover:bg-white hover:text-black"
                      >
                        <Link to={`/showing/${item.showingId}`}>Sold Out</Link>
                      </Button>
                    ) : (
                    <Button asChild size="lg" className={cn('h-12', GREEN_CTA)}>
                      <Link to={`/showing/${item.showingId}`}>
                        {item.noTicketRequired ? (
                          'Free · Details'
                        ) : (
                          <>
                            <Ticket className="h-4 w-4 mr-1" /> Get Tickets
                          </>
                        )}
                      </Link>
                    </Button>
                    )
                  ) : null}
                  <Button
                    size="lg"
                    variant="outline"
                    className="h-12 bg-black/40 border-white/40 text-white hover:bg-white hover:text-black"
                    onClick={() => onSelect?.(item)}
                  >
                    Details
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
