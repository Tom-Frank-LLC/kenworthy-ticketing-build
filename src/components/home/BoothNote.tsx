import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import { cn } from '@/lib/utils';
import { GREEN_CTA } from '@/lib/greenCta';
import { formatShowtime } from '@/lib/datetime';
import { isPast } from '@/lib/purchasable';
import { isRichTextEmpty } from '@/lib/richText';
import { RichText } from '@/components/RichText';
import { MarqueeFrame } from '@/components/MarqueeFrame';
import { dayLabel } from './EditorialCalendar';
import { ShowtimeChips } from './ShowtimeChips';
import type { FeedItem } from './TrailerFeed';
import {
  isInternalLink,
  orderSlides,
  slideAltText,
  type FeaturedSlideView,
} from '@/lib/featuredSlides';
import { useLoadableImage } from '@/hooks/useLoadableImage';
import { Copy } from '@/components/siteCopy/Copy';

/**
 * The showings the curator wants you to see, under the listing on the home
 * page.
 *
 * This used to live at the top of EditorialCalendar, which meant it rendered
 * on /calendar — where it stacked a second <h1> under that page's own title
 * and pushed the actual calendar below a full-width featured poster. The
 * calendar page is for finding a specific showing; the pick belongs on the
 * home page, under the listing, where it reads as a recommendation rather
 * than an obstacle.
 *
 * It used to show exactly one pick. Flagging a second film is_featured simply
 * hid it behind the first, so the flag silently did nothing past the earliest
 * item — every pick now gets a slide.
 *
 * Two sources feed it. The picks derived from the feed are the original one,
 * and everything in it sells a ticket. `featured_slides` is the second, and
 * nothing in it does: a slide is a picture, a headline and a link, written by
 * hand, so that a page with nothing to sell can be the thing pointed at. The
 * Silent Film Festival is the case that forced it — a real page at
 * /silent-film-festival with no showing anywhere behind it, previously
 * promotable only by inventing a fake showing and then hiding it from the
 * listings, the calendar and the box office.
 */

/** Roughly the height of the Upcoming list beside it, so the two sections
 *  read as bands of the same weight rather than one dwarfing the other. A
 *  long note scrolls inside its slide instead of growing the band. */
const BAND = 'lg:h-[440px]';

/**
 * The shape every slide is cut to: artwork on the left, copy on the right, and
 * the call to action in its own cell beneath the artwork.
 *
 * Shared rather than written twice. The two kinds of slide sit in one
 * carousel, and a reader flicking between them is entitled to see one system
 * rather than two layouts that nearly agree. What a pick and a hand-written
 * slide differ in is what they say and where the button points; what they do
 * not differ in is how the band is built, and a duplicated grid is exactly how
 * they would start to.
 *
 * Poster beside the copy, not above it — the same split ShowingPreview settled
 * on, and for the same reason: stacked, the artwork can only be a wide band,
 * and a one-sheet cropped to 16:10 is a strip of someone's chin. Stacks below
 * `md`, where two columns would leave the poster too narrow to read.
 *
 * The button is its own cell under the poster rather than a child of the
 * poster's, so that when the grid collapses to one column the three cells fall
 * in reading order — artwork, what it is, then how to act on it — instead of
 * offering a ticket before naming the film. The copy spans both rows, so a
 * long note grows downward past the button instead of pushing it away from the
 * poster.
 *
 * The row sizes flip at `lg`. Below that the artwork row is `auto` and the
 * copy row takes the slack, which is what keeps a long note from inflating
 * row 1 and leaving the button floating under the poster. At `lg` the band has
 * a fixed height instead, so the artwork row is the flexible one (`1fr`) and
 * the button keeps only what it needs.
 */
function SlideFrame({
  eyebrow,
  media,
  hasMedia,
  cta,
  children,
}: {
  /**
   * The small line above the slide — the day, and whether this is one night
   * of several. Optional, because a hand-written slide has no date and the
   * band's own header already says what kind of thing it is; printing the
   * same two words again in small caps directly beneath that header was the
   * one thing left for it to say.
   */
  eyebrow?: ReactNode;
  /** The artwork cell, already wrapped in whatever control it deserves. */
  media: ReactNode;
  /** Whether `media` is really there — the whole grid changes shape without it. */
  hasMedia: boolean;
  cta: ReactNode;
  /** The copy column. */
  children: ReactNode;
}) {
  return (
    <>
      {eyebrow && (
        <p className="font-serif text-xs uppercase tracking-[0.25em] text-accent mb-5">
          {eyebrow}
        </p>
      )}

      <div
        className={cn(
          'grid gap-6',
          hasMedia &&
            'md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:grid-rows-[auto_1fr] md:gap-x-10 md:gap-y-4 md:items-start',
          hasMedia &&
            `lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)_auto] lg:items-stretch ${BAND}`,
          !hasMedia && BAND,
        )}
      >
        {media}

        <div
          className={cn(
            'min-w-0 flex flex-col',
            hasMedia && 'md:col-start-2 md:row-start-1 md:row-span-2',
            'lg:min-h-0 lg:pr-6',
          )}
        >
          {children}

          {/* With no artwork there is no left column to sit under, so the
              button stays with the copy rather than claiming a cell of its own
              in a single-column grid. */}
          {!hasMedia && cta && <div className="mt-5 shrink-0">{cta}</div>}
        </div>

        {hasMedia && cta && (
          <div className="md:col-start-1 md:row-start-2 lg:self-end">{cta}</div>
        )}
      </div>
    </>
  );
}

/**
 * Below `lg`, the carousel viewport takes the height of the slide actually on
 * screen.
 *
 * Without it the band is as tall as its tallest slide on every slide, because
 * the track is a flex row and a flex row stretches its items to match. On
 * desktop that is exactly right — `BAND` gives every slide the same 440px and
 * there is nothing to reconcile. On a phone there is no band, so the slides
 * are whatever their contents come to, and the shortest pick was left sitting
 * above a screenful of nothing.
 *
 * `max-lg:items-start` on the track is the other half of this and does not
 * work alone: it lets each slide shrink to its own content, but the track is
 * still as tall as the tallest one, so the empty space merely moves out of the
 * slide and underneath it. Measured at 390px before this pair went in, the
 * shortest of three picks carried 1,385px of it.
 *
 * The height is set in pixels rather than left at `auto` because `auto` does
 * not animate, and an unanimated jump reads as the page flinching mid-swipe.
 * The transition is written to the same inline style for want of a prop that
 * reaches the primitive's viewport, and is skipped under
 * `prefers-reduced-motion`. At `lg` the inline height is removed altogether,
 * so the desktop band is the CSS one and nothing here can drift into it.
 */
function useViewportFollowsSlide(api: CarouselApi | undefined) {
  useEffect(() => {
    if (!api) return;

    // `rootNode()` is the `overflow-hidden` viewport the primitive puts the
    // embla ref on, which is the element whose height clips the track.
    const viewport = api.rootNode();
    const desktop = window.matchMedia('(min-width: 1024px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');

    if (!still.matches) viewport.style.transition = 'height 300ms ease-out';

    const apply = () => {
      if (desktop.matches) {
        viewport.style.removeProperty('height');
        return;
      }
      const slide = api.slideNodes()[api.selectedScrollSnap()];
      if (slide) viewport.style.height = `${slide.offsetHeight}px`;
    };

    apply();
    api.on('select', apply);
    api.on('reInit', apply);
    desktop.addEventListener('change', apply);

    // Posters arrive after first paint and rich text reflows on a font swap,
    // so the height that was right at mount is not necessarily right a moment
    // later. Watching every slide rather than the selected one keeps this
    // correct across a swipe that lands on a slide which resized off screen.
    const observer = new ResizeObserver(apply);
    api.slideNodes().forEach((slide) => observer.observe(slide));

    return () => {
      api.off('select', apply);
      api.off('reInit', apply);
      desktop.removeEventListener('change', apply);
      observer.disconnect();
      viewport.style.removeProperty('height');
      viewport.style.removeProperty('transition');
    };
  }, [api]);
}

/** The artwork cell's own classes, shared by the two things that fill it. */
const MEDIA_CELL =
  'group block w-full max-w-[300px] md:max-w-none mx-auto md:mx-0 md:col-start-1 md:row-start-1 lg:h-full lg:min-h-0';

/**
 * The picture on a slide.
 *
 * `contain` on a muted plinth, not `cover`: the artwork is not reliably a
 * one-sheet. Square and landscape promo graphics are common here, and cropping
 * those to 2:3 cuts the title clean off. Inside the fixed band the frame stops
 * being 2:3 and becomes whatever height is left — `contain` means the artwork
 * still shows whole, just letterboxed on the plinth.
 */
function SlideImage({ src, alt, onError }: { src: string; alt: string; onError: () => void }) {
  return (
    <div className="relative overflow-hidden rounded-sm bg-muted lg:h-full">
      <img
        src={src}
        alt={alt}
        onError={onError}
        loading="lazy"
        decoding="async"
        className="w-full aspect-[2/3] object-contain transition-transform duration-700 group-hover:scale-[1.02] lg:aspect-auto lg:h-full"
      />
    </div>
  );
}

/**
 * The prose on a slide — a curator's note, or a slide's blurb.
 *
 * Scrolls rather than clamps, so a long one grows a scrollbar instead of the
 * band. tabIndex makes the region reachable by keyboard; Chrome does not focus
 * a scroll container on its own.
 *
 * Because it scrolls rather than clamps, the copy renders formatted, through
 * the ticket page's own renderer: the clamp is what forces a teaser to
 * flatten, and there is none here. It sits in the copy column as body copy,
 * never nested inside a control — an `<a>` inside a `<button>` is invalid HTML
 * and browsers recover from it unpredictably.
 */
function SlideCopy({ label, html }: { label: string; html: string | null | undefined }) {
  return (
    // `group`, not `region`. A scrollable block of copy is not a page
    // landmark, and two of these can carry the same production — the
    // curator's pick and the showing preview both label themselves after the
    // title, which axe reports as `landmark-unique` and a screen reader reads
    // as two identically-named landmarks. `group` still takes the name and
    // still pairs with tabIndex so the panel can be scrolled from a keyboard.
    <div
      tabIndex={0}
      role="group"
      aria-label={label}
      className="themed-scroll min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      {/* Clamped below `lg`, scrolling at `lg`. The band only bounds the note
          on desktop (`BAND` is `lg:`-prefixed and the scroll with it), so on a
          phone the note had no bound at all: a 236-word description measured
          1,447px, making one slide 2,198px on an 844px screen. That is also
          what produced the empty space the clamp is really here to remove —
          the carousel track is a flex row, so every slide was stretched to
          that tallest one, and the shortest pick carried 1,385px of nothing
          beneath it. Bounding the note fixes both, because the note is the
          only part of a slide whose height varies; the poster is a constant
          450px.

          Nothing is lost to the clamp. The note is the production's
          description, and tapping the poster or the title opens the drawer
          that prints it in full, as does /showing/:id behind the button.

          `rich-text-teaser` is what makes the clamp count lines rather than
          margin boxes — see the note on it in src/index.css. It is scoped to
          `max-lg` because at `lg` the note scrolls instead, where the
          paragraph spacing it zeroes is still doing its job. */}
      <RichText
        html={html}
        className="max-lg:rich-text-teaser font-serif italic text-foreground/80 leading-relaxed line-clamp-6 lg:line-clamp-none"
      />
    </div>
  );
}

/**
 * `production` — the title was picked, so the slide speaks for the whole run
 * and lists the other dates. `showing` — one night was picked, so it speaks
 * for that night only and stays silent about the rest.
 */
type PickKind = 'production' | 'showing';

function Pick({
  item,
  kind,
  onSelect,
}: {
  item: FeedItem;
  kind: PickKind;
  onSelect?: (item: FeedItem) => void;
}) {
  // On the text, not the string: an editor the author cleared out stores
  // `<p></p>`, which is truthy and would otherwise reserve the note's row in
  // the band for nothing.
  const hasNote = !isRichTextEmpty(item.curatorNote);
  // A poster that fails to load counts as none, so the slide takes its
  // no-artwork shape rather than framing a broken image.
  const poster = useLoadableImage(item.posterUrl);
  const hasPoster = poster.src !== null;

  // useFeed drops finished showings when it loads, so this only bites in a
  // tab left open across an end — which is the one case where the page would
  // otherwise sell a finished screening. The rule is src/lib/purchasable.ts.
  const cta =
    item.showingId && !isPast({ start_time: item.startTime }, { duration_minutes: item.durationMinutes }) ? (
      // A pick that has since sold out is still worth showing — it is the
      // curator's note that earned the slot, and the date and venue are still
      // worth reading. What goes is the green button and the promise in it.
      <Button
        asChild
        variant={item.manuallySoldOut ? 'secondary' : 'default'}
        className={cn('h-11', !item.manuallySoldOut && GREEN_CTA)}
      >
        <Link to={`/showing/${item.showingId}`}>
          {/* A pick can be a free community night as easily as a paid one, and
              on those there is nothing to get. The slide still links through —
              the showing page is where the time and the venue are. */}
          {item.manuallySoldOut
            ? 'Sold Out'
            : item.noTicketRequired
              ? 'Free · Details'
              : 'Get Tickets'}{' '}
          <ArrowRight className="h-4 w-4 ml-1" />
        </Link>
      </Button>
    ) : null;

  return (
    <SlideFrame
      hasMedia={hasPoster}
      cta={cta}
      eyebrow={
        <>
          {/* The band's header already says "Curator's Pick", so a real pick
              leads with the day and nothing else. The fallback item — the
              first thing on when nobody flagged anything — is not a pick,
              and keeps a word that says so. */}
          {!item.isFeatured && !item.isFeaturedShowing && 'Featured · '}
          {dayLabel(item.startTime)}
          {/* Said out loud only when the pick is a single night out of several.
              On a production pick the dates are listed in full below, so
              labelling it would be noise; on a film that only plays once there
              is no "this night rather than that one" to draw. */}
          {kind === 'showing' && (item.upcomingShowings?.length ?? 0) > 1 && (
            <span className="text-muted-foreground"> · this screening</span>
          )}
        </>
      }
      media={
        poster.src ? (
          <button
            type="button"
            onClick={() => onSelect?.(item)}
            aria-label={`Details for ${item.title}`}
            className={MEDIA_CELL}
          >
            <SlideImage src={poster.src} alt={item.title} onError={poster.onError} />
          </button>
        ) : null
      }
    >
      {/* h3: the band's "Curator's Pick" header is the h2, and the marquee
          still owns the page's only h1. */}
      <h3 className="font-display text-3xl md:text-4xl leading-tight mb-2">
        <button
          type="button"
          onClick={() => onSelect?.(item)}
          className="text-left hover:text-primary transition-colors"
        >
          {item.title}
        </button>
      </h3>
      <p className="font-serif text-sm text-muted-foreground mb-3">
        {formatShowtime(item.startTime, "EEEE, MMMM d 'at' h:mm a")}
      </p>
      {hasNote && <SlideCopy label={`About ${item.title}`} html={item.curatorNote} />}
      {/* The rest of the run — the same chips the listing preview offers, and
          only on a production pick. A picked *showing* is a recommendation of
          one night; listing the others underneath would argue with it. */}
      {kind === 'production' && (
        <ShowtimeChips
          showings={item.upcomingShowings}
          currentShowingId={item.showingId}
          headingId={`pick-also-playing-${item.id}`}
          headingLevel="h4"
          className="mt-5 shrink-0"
        />
      )}
    </SlideFrame>
  );
}

/**
 * A slide somebody wrote, rather than one derived from a showing.
 *
 * Everything it says is in the row: the picture, the headline, the sentence,
 * and where the button goes. There is no production behind it, so there is no
 * drawer to open and no date to print — which is the point. It is how a page
 * that sells nothing gets into a band that otherwise only holds things that
 * do.
 *
 * The button is the ordinary primary one, not the green ticket CTA. Green is
 * scarcity on this site and `src/lib/greenCta.ts` lists every place it is
 * allowed to appear; a slide that links to a page is not a sale, and painting
 * its button green would spend that meaning on a page visit.
 */
function ManualSlide({ slide }: { slide: FeaturedSlideView }) {
  const internal = isInternalLink(slide.link_url);

  // An external link opens in a new tab: the reader came to the home page to
  // browse, and an outside promo is a detour rather than a destination. `rel`
  // carries noopener because the new tab would otherwise hold a handle on ours
  // through `window.opener`, and noreferrer so the destination is not told
  // which page sent them. An internal one goes through the router, or the SPA
  // reloads itself whole to move one page sideways.
  const external = { target: '_blank', rel: 'noopener noreferrer' } as const;

  const label = (
    <>
      {slide.cta_label} <ArrowRight className="h-4 w-4 ml-1" />
    </>
  );

  const cta = (
    <Button asChild className="h-11">
      {internal ? (
        <Link to={slide.link_url}>{label}</Link>
      ) : (
        <a href={slide.link_url} {...external}>
          {label}
        </a>
      )}
    </Button>
  );

  // The picture is clickable, because a reader who has decided aims at the
  // artwork before the button. It is hidden from assistive technology and
  // taken out of the tab order rather than labelled: it goes exactly where the
  // button below it goes, and two stops at one destination is a tax on anyone
  // navigating by keyboard or by a list of links.
  const image = useLoadableImage(slide.imageUrl);
  const picture = image.src ? (
    <SlideImage src={image.src} alt={slideAltText(slide)} onError={image.onError} />
  ) : null;

  return (
    <SlideFrame
      hasMedia={picture !== null}
      cta={cta}
      media={
        picture &&
        (internal ? (
          <Link to={slide.link_url} aria-hidden="true" tabIndex={-1} className={MEDIA_CELL}>
            {picture}
          </Link>
        ) : (
          <a href={slide.link_url} {...external} aria-hidden="true" tabIndex={-1} className={MEDIA_CELL}>
            {picture}
          </a>
        ))
      }
    >
      <h3 className="font-display text-3xl md:text-4xl leading-tight mb-3">{slide.title}</h3>
      {!isRichTextEmpty(slide.blurb) && (
        <SlideCopy label={`About ${slide.title}`} html={slide.blurb} />
      )}
    </SlideFrame>
  );
}

/** First sighting of each production wins; the feed is already date-sorted. */
function dedupeByProduction(items: FeedItem[]): FeedItem[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const key = `${i.type}:${i.productionId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Which of the two components a slide is, kept in one place. */
function Slide({
  slide,
  onSelect,
}: {
  slide: CarouselSlide;
  onSelect?: (item: FeedItem) => void;
}) {
  return slide.source === 'manual' ? (
    <ManualSlide slide={slide.slide} />
  ) : (
    <Pick item={slide.item} kind={slide.kind} onSelect={onSelect} />
  );
}

/**
 * One slide, whichever of the two sources it came from.
 *
 * A discriminated union rather than a lowest-common-denominator object,
 * because the two are genuinely different things: a feed pick knows a
 * production, a date and a ticket, and a manual slide knows none of that and
 * knows a link instead. Flattening them into a shared `{image, title, blurb,
 * cta}` shape would mean building that shape from a FeedItem — reimplementing
 * the Get-Tickets rules, the past-showing guard and the run's other dates on
 * the way. What the carousel actually needs held in common is the *frame*, and
 * that is `SlideFrame`, not the data.
 */
export type CarouselSlide =
  | { source: 'manual'; key: string; slide: FeaturedSlideView }
  | { source: 'feed'; key: string; item: FeedItem; kind: PickKind };

/**
 * The running order of the band.
 *
 * Manual slides lead, in the admin's own `display_order`; the picks derived
 * from the feed follow, chronologically. Two orders rather than one merged
 * sort, and deliberately: a manual slide has no date to sort by — a festival
 * in November and a standing rentals promo are not points on the same line as
 * "Thursday at 7" — so any unified sort would have to invent a date for it,
 * and an invented date is a rule the admin cannot see. "Yours first, in the
 * order you gave; then what's on, soonest first" is a sentence they can hold
 * in their head, and it is the one that lets a festival promo lead the band on
 * the week it matters.
 *
 * The fallback is unchanged in spirit and narrower in fact: the first
 * chronological item, but only when *neither* source produced anything. A
 * hand-written slide is a deliberate choice, and stapling an unpicked film to
 * it to avoid a one-slide carousel would be second-guessing that.
 */
export function buildSlides(
  items: FeedItem[],
  slides: FeaturedSlideView[] = [],
): CarouselSlide[] {
  const manual: CarouselSlide[] = orderSlides(slides).map((slide) => ({
    source: 'manual',
    key: `manual-${slide.id}`,
    slide,
  }));

  // Two independent flags feed the other source, and a title may carry both.
  //
  // A picked *production* is one slide for the whole run. A FeedItem is a
  // showing (see the type), so a featured film playing four times arrives as
  // four items differing only by date; deduping keeps the first, and because
  // the feed is date-sorted that is the soonest — the one Get Tickets should
  // point at. The other dates are listed on the slide rather than thrown away.
  //
  // A picked *showing* is one slide for that night, and is not deduped: two
  // flagged nights of the same film are two deliberate picks, not a mistake.
  //
  // Both set on one title is not a conflict to resolve. It reads as "see this
  // film, and especially this night", so it produces both slides.
  const productionPicks = dedupeByProduction(items.filter((i) => i.isFeatured)).map(
    (item) => ({ item, kind: 'production' as const }),
  );
  const showingPicks = items
    .filter((i) => i.isFeaturedShowing)
    .map((item) => ({ item, kind: 'showing' as const }));

  // Chronological across both kinds, so this half reads as a running order
  // rather than as two lists stapled together.
  const flagged = [...productionPicks, ...showingPicks]
    .sort((a, b) => new Date(a.item.startTime).getTime() - new Date(b.item.startTime).getTime())
    // A film can appear twice — once for its run, once for a singled-out
    // night — so the key has to carry the kind as well as the item.
    .map(({ item, kind }): CarouselSlide => ({ source: 'feed', key: `${kind}-${item.id}`, item, kind }));

  if (manual.length > 0 || flagged.length > 0) return [...manual, ...flagged];

  // Nothing picked at all. Falls back to the first chronological item so the
  // section never renders empty. Unlike the old placement, nothing is removed
  // from the calendar to build this — the listing on /calendar shows every
  // showing including these, so a featured film is no longer missing from the
  // page that exists to list them all.
  return items
    .slice(0, 1)
    .map((item): CarouselSlide => ({ source: 'feed', key: `production-${item.id}`, item, kind: 'production' }));
}

export function BoothNote({
  items,
  slides = [],
  onSelect,
}: {
  items: FeedItem[];
  /**
   * The hand-written slides, already filtered to the ones the public may see.
   *
   * Optional, and empty by default: every caller that has nothing to add — the
   * tests, and any future page that wants the band without the manual source —
   * gets the old behaviour without saying so.
   */
  slides?: FeaturedSlideView[];
  onSelect?: (item: FeedItem) => void;
}) {
  const picks = buildSlides(items, slides);

  // Before the early return: this is a hook, and a band that renders nothing
  // today may render three picks tomorrow without remounting.
  const [api, setApi] = useState<CarouselApi>();
  useViewportFollowsSlide(api);

  if (picks.length === 0) return null;

  const single = picks.length === 1;

  return (
    <section className="relative border-b border-accent/20 bg-background">
      {/* Full-bleed now, so the band needs its own edges.

          It darkens towards black rather than towards `--background`. Fading
          the edges to the background colour is the obvious way to write this
          and it paints nothing whatsoever — the band already *is* that colour.
          `--background` is 6% lightness, so black is the only direction with
          any room left in it.

          Darkening cannot cost text contrast here: every glyph in the band is
          light on dark, so a darker ground raises the ratio rather than
          lowering it. It also sits behind the content (the inner wrapper is
          `relative`), which keeps the poster and the green CTA at full
          strength while the empty margins carry the falloff. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 100% at 50% 50%, hsl(0 0% 0% / 0) 45%, hsl(0 0% 0% / 0.55) 100%)',
        }}
      />

      <div className="container relative py-10 md:py-14">
        {/* The same header the Upcoming band wears — eyebrow, then the
            section's h2 — so the two bands read as one system.

            The h2 is what puts each pick's title at h3 below it. It stays up
            even on a week when nothing was flagged and the band is showing
            the first thing on: the band is the "what to see" shelf either
            way, and a header that comes and goes with the flag would read as
            the page changing shape. The slide's own eyebrow is what says
            "Featured" rather than a pick in that case. */}
        <div className="mb-6 text-right">
          <Copy k="pick.eyebrow" as="p" className="text-xs uppercase tracking-[0.2em] text-accent font-semibold mb-2" />
          <Copy k="pick.heading" as="h2" className="font-display text-3xl md:text-4xl uppercase tracking-wide" />
        </div>

        {/* The slides sit inside the ring of bulbs off the Kenworthy's own
            marquee — the same `MarqueeFrame` at the same panel weight the
            concessions menu wears, so a change to the ring in index.css lands
            in both places at once. The ring is ornamental and `aria-hidden`
            inside the component, so nothing in it enters the reading order;
            it is static, so there is no reduced-motion case. */}
        <MarqueeFrame className="bg-card/30 rounded-sm">
          {single ? (
            <Slide slide={picks[0]} onSelect={onSelect} />
          ) : (
            // No autoplay, so there is no motion the reader did not ask for and
            // nothing to gate on prefers-reduced-motion. The arrows clamp at the
            // ends rather than looping — a disabled Next is how the reader
            // learns there are three picks and they have seen all three.
            // `lg:px-16` opens a lane down each side for the arrows. Without
            // it they would sit on the poster, which starts at the container's
            // own gutter — there is no spare margin in a full-bleed band to
            // hang them in, which is also why the primitive's default
            // `-left-12` is wrong here: it parks them off the page.
            <Carousel
              opts={{ align: 'start', loop: false }}
              aria-label="Staff picks"
              className="relative lg:px-16"
              setApi={setApi}
            >
              {/* `max-lg:items-start` stops the flex row stretching every slide
                  to the tallest one; `useViewportFollowsSlide` then brings the
                  viewport down to the slide on screen. Neither works without the
                  other — see the hook, which also owns the height transition:
                  the element it animates is this one's parent inside the
                  primitive, and there is no prop that reaches it. */}
              <CarouselContent className="max-lg:items-start">
                {picks.map((pick) => (
                  <CarouselItem key={pick.key}>
                    <Slide slide={pick} onSelect={onSelect} />
                  </CarouselItem>
                ))}
              </CarouselContent>
  
              {/* Two placements, one pair of buttons. From `lg` they are tall
                  pills flanking the slide, where the band has a fixed height to
                  centre them against. Below that they stay in this row: the
                  slide is stacked and full-bleed there, so a centred side arrow
                  would land on the copy rather than beside it — and touch has
                  the swipe anyway. Going absolute at `lg` takes them out of
                  this flex row, which then holds nothing in flow — so the
                  margin goes with them, or the ring would carry an empty row's
                  worth of space under the slide. */}
              <div className="mt-6 lg:mt-0 flex items-center justify-end gap-3">
                <CarouselPrevious className="static translate-y-0 h-11 w-11 lg:absolute lg:left-0 lg:top-1/2 lg:-translate-y-1/2 lg:h-16 lg:w-11" />
                <CarouselNext className="static translate-y-0 h-11 w-11 lg:absolute lg:right-0 lg:top-1/2 lg:-translate-y-1/2 lg:h-16 lg:w-11" />
              </div>
            </Carousel>
          )}
        </MarqueeFrame>
      </div>
    </section>
  );
}
