import { useMemo, useState } from 'react';
import { SEO } from '@/components/SEO';
import { SearchBar } from '@/components/SearchBar';
import { CalendarHero } from '@/components/calendar/CalendarHero';
import { EditorialCalendar } from '@/components/home/EditorialCalendar';
import { MonthCalendar } from '@/components/home/MonthCalendar';
import { ShowingPreview } from '@/components/home/ShowingPreview';
import { ProductionDetailDrawer } from '@/components/ProductionDetailDrawer';
import { useFeed, filterFeed } from '@/hooks/useFeed';
import { useCalendarHistory } from '@/hooks/useCalendarHistory';
import { useIsSplitLayout } from '@/hooks/use-mobile';
import type { FeedItem } from '@/components/home/TrailerFeed';
import { Button } from '@/components/ui/button';
import { List as ListIcon, Calendar as CalendarIcon } from 'lucide-react';
import { SiteCopyPage } from '@/components/siteCopy/SiteCopyPage';
import { Copy } from '@/components/siteCopy/Copy';
import { CALENDAR_COPY } from '@/content/copy/calendar';

export default function CalendarPage() {
  const { feed, productionsById, loading } = useFeed();
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'list' | 'month'>('month');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const filtered = useMemo(() => filterFeed(feed, query), [feed, query]);

  // What already played, for the month grid only. The List stays a forward
  // "what's on" planner, and the shared feed — which the home page and the
  // showing pages also read — stays upcoming-only. Loaded a month at a time as
  // the reader pages, twelve months back at most (see useCalendarHistory).
  // Search covers the months loaded so far, not the whole year.
  const [monthsInView, setMonthsInView] = useState<Date[]>([]);
  const history = useCalendarHistory(monthsInView);
  const monthItems = useMemo(() => {
    if (history.items.length === 0) return filtered;
    // A showing that ends while the page is open can sit in both until the
    // feed next refreshes; the live copy wins.
    const live = new Set(feed.map((i) => i.showingId));
    const past = filterFeed(history.items, query).filter((i) => !live.has(i.showingId));
    return [...past, ...filtered];
  }, [filtered, history.items, feed, query]);

  // The List view at `lg` and up has a whole empty column next to it, so the
  // picked showing is shown there instead of behind a slide-out sheet. The
  // month grid has no such column — it already spans the width — and below
  // `lg` a side pane would stack under the entire list, out of reach. Both of
  // those keep the drawer.
  const splitLayout = useIsSplitLayout();
  const inlinePreview = view === 'list' && splitLayout;

  // Opens on the first row, which is the one the reader's eye lands on. This
  // used to prefer the is_featured item because EditorialCalendar lifted that
  // item to the top of the list; the list is plain chronological order now, so
  // preferring it would highlight a row somewhere down the page instead.
  const previewItem =
    filtered.find(i => i.id === previewId) ??
    filtered[0] ??
    null;

  const openDrawer = (item: FeedItem) => {
    const prod = productionsById.get(`${item.type}:${item.productionId}`);
    if (!prod) return;
    const showings = feed
      .filter(f => f.type === item.type && f.productionId === item.productionId)
      .map(f => ({ id: f.showingId, start_time: f.startTime, ticket_price: f.ticketPrice ?? 0 }));
    setSelected({ ...prod, type: item.type, showings });
    setDrawerOpen(true);
  };

  const handleSelect = (item: FeedItem) => {
    // Nothing that has ended opens the drawer or the preview: both lead to
    // checkout. The grid draws ended showings as text, so this is the second
    // lock on the same door, not the first.
    if (item.ended) return;
    if (inlinePreview) {
      setPreviewId(item.id);
      return;
    }
    openDrawer(item);
  };

  return (
    <>
      <SEO
        title="Calendar — Kenworthy"
        description="Browse every upcoming film, live performance, and event at Kenworthy Performing Arts Centre on Main Street in Moscow, Idaho."
        path="/calendar"
      />
      {/* The eyebrow, the H1 and the intro line used to sit here as plain text.
          They moved into the hero rather than being duplicated under it —
          two stacked headers say the same thing twice and push the listing
          further down the page, which is the opposite of what the image is
          for. */}
      <SiteCopyPage page={CALENDAR_COPY}>
      <CalendarHero />

      <div className="container py-10 md:py-14">
        <div className="flex flex-wrap items-center gap-3 mb-8">
          <SearchBar value={query} onChange={setQuery} />
          <div
            role="tablist"
            aria-label="Choose view"
            className="inline-flex items-center rounded-md border border-accent/30 bg-card p-1 ml-auto"
          >
            <Button
              type="button"
              role="tab"
              aria-selected={view === 'list'}
              variant={view === 'list' ? 'default' : 'ghost'}
              size="sm"
              className="gap-2 h-8"
              onClick={() => setView('list')}
            >
              <ListIcon className="h-4 w-4" /> List
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={view === 'month'}
              variant={view === 'month' ? 'default' : 'ghost'}
              size="sm"
              className="gap-2 h-8"
              onClick={() => setView('month')}
            >
              <CalendarIcon className="h-4 w-4" /> Calendar
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="font-serif italic text-muted-foreground">Loading the calendar…</p>
        ) : (view === 'month' ? monthItems : filtered).length === 0 ? (
          <p className="font-serif italic text-muted-foreground">
            {query ? `No showings match "${query}".` : <Copy k="list.empty" />}
          </p>
        ) : view === 'month' ? (
          <MonthCalendar
            items={monthItems}
            onSelect={handleSelect}
            historyFrom={history.from}
            historyLoading={history.loading}
            historyFailed={history.failed}
            onMonthsInView={setMonthsInView}
          />
        ) : inlinePreview ? (
          // Widened with ShowingPreview's portrait split: the pane carries two
          // columns of its own now, and 1.1fr was sized for a stacked card.
          <div className="grid grid-cols-[1fr_1.6fr] gap-10 items-start">
            <EditorialCalendar
              items={filtered}
              onSelect={handleSelect}
              selectedId={previewItem?.id ?? null}
              compact
            />
            {previewItem && (
              // In this mode the preview *is* the detail view — it carries the
              // showtimes and the trailer itself now, which is what the drawer
              // this column replaces was for. The drawer below is still mounted
              // for the month grid and for anything narrower than `lg`.
              <ShowingPreview
                item={previewItem}
                className="min-w-0 sticky sticky-below-header self-start"
              />
            )}
          </div>
        ) : (
          <EditorialCalendar items={filtered} onSelect={handleSelect} />
        )}
      </div>
      </SiteCopyPage>

      <ProductionDetailDrawer
        production={selected}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      />
    </>
  );
}
