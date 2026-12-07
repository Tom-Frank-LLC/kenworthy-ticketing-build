// The admin Overview.
//
// The money cards read SQUARE, not our own tables. That is the whole point of
// this component's shape: the theatre's revenue lives in Square — Point of Sale,
// Square Online, invoices — and exactly one order has ever come through this
// build. Computing revenue from `tickets` and `concession_sales`, as this tab
// used to, returned ~zero for every card. It was not broken arithmetic; it was
// the wrong source. See docs/SQUARE-TRANSACTION-CONVENTIONS.md.
//
// Genre Popularity and Venue Utilization stay build-sourced, because neither
// exists in Square: genre is a `movies`/`events`/`concerts` column, and seat
// capacity is `showings.total_seats`. They are labelled as such on the cards, so
// a sparse genre chart next to a full revenue chart reads as "we only know this
// for showings in the build" rather than as a bug.

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CollapsibleSection } from './CollapsibleSection';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DollarSign, TrendingUp, Users, BarChart3, UtensilsCrossed, RefreshCw } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { tallyGenres } from '@/lib/genres';
import { LaborVsSales } from './labor/LaborVsSales';
import { SalesReportSection } from './SalesReportSection';

/**
 * How many bars a ranked chart shows before the rest fold into "Other".
 *
 * Revenue by Category comes back from Square with ~18 categories. As a pie
 * that was 18 slices, 18 labels and a six-colour cycle that repeated three
 * times, so nothing on it could be read. Ranked bars in one hue need no
 * legend and no per-item colour at all, and folding the tail keeps the axis
 * short enough that every name is legible.
 */
const RANKED_BARS = 9;

/** One slice of a bar, e.g. a sales channel. Values in the row's own unit. */
type Segment = { key: string; value: number };

/**
 * `folded`: the names an "Other" row stands for, so it can say which.
 * `segments`: when present, the bar is split by these and they sum to `value`.
 */
type RankedRow = { name: string; value: number; folded?: string[]; segments?: Segment[] };

/** Sort descending, keep the top N, and sum the rest into one "Other" row. */
function rankWithOther(
  rows: Array<{ name: string; value: number; segments?: Segment[] }>,
  keep = RANKED_BARS,
): RankedRow[] {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const head = sorted.length > keep + 1 ? sorted.slice(0, keep) : sorted;
  const tail = sorted.slice(head.length);
  const out: RankedRow[] = head.map(r => ({ name: r.name, value: r.value, segments: r.segments }));
  if (tail.length > 0) {
    // The folded row keeps its split too: summed segment by segment.
    const sums = new Map<string, number>();
    for (const r of tail) for (const s of r.segments ?? []) sums.set(s.key, (sums.get(s.key) ?? 0) + s.value);
    out.push({
      name: `Other (${tail.length} more)`,
      value: +tail.reduce((sum, r) => sum + r.value, 0).toFixed(2),
      folded: tail.map(r => r.name),
      segments: sums.size ? [...sums].map(([key, value]) => ({ key, value: +value.toFixed(2) })) : undefined,
    });
  }
  return out;
}

/**
 * Where it was sold: Square's sales channel. Fixed order and colour, so a
 * channel looks the same on every row. The website covers this build's own
 * box office screen and the Stand too — Square cannot tell those from online.
 */
const CHANNEL_ORDER = ['in_person', 'website', 'invoices', 'square_online', 'other'] as const;
const CHANNEL_STYLE: Record<string, { short: string; color: string }> = {
  in_person: { short: 'In person', color: 'hsl(var(--chart-1))' },
  website: { short: 'Website', color: 'hsl(var(--chart-4))' },
  invoices: { short: 'Invoices', color: 'hsl(var(--chart-2))' },
  square_online: { short: 'Square Online', color: 'hsl(var(--chart-3))' },
  other: { short: 'Other channel', color: 'hsl(var(--muted-foreground))' },
};
const channelRank = (k: string) => {
  const i = (CHANNEL_ORDER as readonly string[]).indexOf(k);
  return i === -1 ? CHANNEL_ORDER.length : i;
};

const RANGES = [
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: 'ytd', label: 'Year to date' },
  { key: 'custom', label: 'Custom' },
] as const;

type RangeKey = typeof RANGES[number]['key'];

/**
 * Exactly what `square-analytics` returns. Money is always in cents.
 *
 * These figures come from Square's Reporting API — the same engine behind
 * Square's own Dashboard reports — so they agree with Square by construction.
 * The previous implementation summed /v2/orders/search here and under-reported
 * by ~35%. See docs/briefs/FINDINGS-square-reporting-api.md.
 */
interface Analytics {
  range: { start: string; end: string };
  granularity: 'day' | 'month';
  totals: {
    totalCollectedCents: number;
    netSalesCents: number;
    grossSalesCents: number;
    ticketsSold: number;
    avgPerTicketCents: number;
    concessionRevenueCents: number;
    refundCount: number;
    refundCents: number;
    tipsCents: number;
    taxCents: number;
  };
  revenueByDay: Array<{
    date: string;
    ticketsCents: number;
    concessionsCents: number;
    passesCents: number;
    rentalsCents: number;
    otherCents: number;
    totalCents: number;
  }>;
  revenueByCategory: Array<{
    name: string;
    amountCents: number;
    quantity: number;
    /** Gross per sales channel; missing on a response from an older function. */
    channels?: Record<string, number>;
  }>;
  channels?: Array<{ key: string; label: string; amountCents: number }>;
  topPerformers: Array<{ title: string; revenueCents: number; count: number }>;
  uncategorized: Array<{ name: string; amountCents: number; quantity: number }>;
  meta: { orders: number; categories: number; truncated: boolean; source: string };
  cached?: boolean;
}

/** Build-sourced rows, for the two cards Square cannot answer. */
interface ShowingTicketRow {
  showing_id: string;
  status: string;
  showings: {
    total_seats: number;
    venue_id: string | null;
    movies: { genre: string | null } | null;
    events: { genre: string | null } | null;
    live_performances: { genre: string | null } | null;
    venues: { name: string } | null;
  } | null;
}

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export default function AnalyticsTab() {
  const [range, setRange] = useState<RangeKey>('30d');
  const [custom, setCustom] = useState({ start: '', end: '' });
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tickets, setTickets] = useState<ShowingTicketRow[]>([]);

  const load = useCallback(async (opts: { refresh?: boolean } = {}) => {
    // A custom range is only a valid query once both ends are set; until then
    // keep showing the last good result rather than asking Square for nonsense.
    if (range === 'custom' && !(custom.start && custom.end)) return;
    setLoading(true);
    setError(null);
    const { data: res, error: err } = await supabase.functions.invoke('square-analytics', {
      body: { range, start: custom.start || undefined, end: custom.end || undefined, refresh: opts.refresh },
    });
    if (err || (res as { error?: string })?.error) {
      setError((res as { error?: string })?.error || err?.message || 'Could not read Square.');
      setData(null);
    } else {
      setData(res as Analytics);
    }
    setLoading(false);
  }, [range, custom.start, custom.end]);

  useEffect(() => { void load(); }, [load]);

  // Build-sourced, and independent of the Square range — these two cards
  // describe what the build knows about its own showings.
  useEffect(() => {
    (async () => {
      const { data: rows } = await fetchAllRows<ShowingTicketRow>((from, to) =>
        supabase
          .from('tickets')
          .select('showing_id, status, showings(total_seats, venue_id, movies(genre), events(genre), live_performances(genre), venues(name))')
          .eq('status', 'confirmed')
          .range(from, to) as unknown as PromiseLike<{ data: ShowingTicketRow[] | null; error: null }>);
      setTickets(rows);
    })();
  }, []);

  const t = data?.totals;

  const revenueSeries = (data?.revenueByDay ?? []).map(d => ({
    date: d.date.slice(5),
    tickets: d.ticketsCents / 100,
    concessions: d.concessionsCents / 100,
    // `?? 0`: a response cached by an isolate still on the previous version
    // has no passes or rentals fields.
    passes: (d.passesCents ?? 0) / 100,
    rentals: (d.rentalsCents ?? 0) / 100,
    other: d.otherCents / 100,
  }));

  const categoryData = rankWithOther(
    (data?.revenueByCategory ?? []).map(c => {
      const segments = Object.entries(c.channels ?? {})
        .filter(([, v]) => v)
        .map(([key, v]) => ({ key, value: +((v as number) / 100).toFixed(2) }))
        .sort((a, b) => channelRank(a.key) - channelRank(b.key));
      return {
        name: c.name,
        value: +(c.amountCents / 100).toFixed(2),
        segments: segments.length ? segments : undefined,
      };
    }),
  );
  const channelLegend = [...(data?.channels ?? [])].sort((a, b) => channelRank(a.key) - channelRank(b.key));
  /** "In person $3,700 · Website $60" — the split in words, not only colour. */
  const channelText = (r: RankedRow) =>
    r.segments && r.segments.length > 0
      ? [...r.segments]
          .sort((a, b) => channelRank(a.key) - channelRank(b.key))
          .map(s => `${CHANNEL_STYLE[s.key]?.short ?? s.key} $${s.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
          .join(' · ')
      : null;

  // Full titles: RankedBars wraps long names instead of cutting them.
  const topPerformers: RankedRow[] = (data?.topPerformers ?? []).map(p => ({
    name: p.title,
    value: +(p.revenueCents / 100).toFixed(2),
  }));
  const topPerformerCounts = new Map((data?.topPerformers ?? []).map(p => [p.title, p.count]));

  // --- Genre popularity (build-sourced) ---
  // A production carries its genres as one comma-separated string, so a ticket
  // to a Drama/Comedy double bill counts toward both slices. That makes the
  // slices add up to more than the ticket count, which is correct for a
  // "what do people come for" chart and wrong for a "how many tickets" one —
  // this is the former.
  const genreData = rankWithOther(
    tallyGenres(
      tickets.map(t => {
        const s = t.showings;
        if (!s) return null;
        return s.movies?.genre || s.events?.genre || s.live_performances?.genre || 'Other';
      }),
    ).map(({ genre, count }) => ({ name: genre, value: count })),
    8,
  );

  // --- Venue utilization (build-sourced) ---
  const venueMap: Record<string, { name: string; ticketsSold: number; showingIds: Set<string>; totalCapacity: number }> = {};
  tickets.forEach(t => {
    const s = t.showings;
    if (!s?.venues?.name || !s.venue_id) return;
    const name = s.venues.name;
    if (!venueMap[name]) venueMap[name] = { name, ticketsSold: 0, showingIds: new Set(), totalCapacity: 0 };
    venueMap[name].ticketsSold += 1;
    if (!venueMap[name].showingIds.has(t.showing_id)) {
      venueMap[name].showingIds.add(t.showing_id);
      venueMap[name].totalCapacity += s.total_seats ?? 0;
    }
  });
  const venueData = Object.values(venueMap).map(v => ({
    name: v.name,
    utilization: v.totalCapacity > 0 ? +((v.ticketsSold / v.totalCapacity) * 100).toFixed(1) : 0,
    tickets: v.ticketsSold,
  }));

  return (
    <div className="space-y-6">
      {/* Range selector */}
      <div className="flex flex-wrap items-center gap-2">
        {RANGES.map(r => (
          <Button
            key={r.key}
            size="sm"
            variant={range === r.key ? 'default' : 'outline'}
            onClick={() => setRange(r.key)}
          >
            {r.label}
          </Button>
        ))}
        {range === 'custom' && (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={custom.start}
              onChange={e => setCustom(c => ({ ...c, start: e.target.value }))}
              className="w-auto"
              aria-label="Range start"
            />
            <span className="text-muted-foreground">to</span>
            <Input
              type="date"
              value={custom.end}
              onChange={e => setCustom(c => ({ ...c, end: e.target.value }))}
              className="w-auto"
              aria-label="Range end"
            />
          </div>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void load({ refresh: true })}
          disabled={loading}
          className="ml-auto"
        >
          <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <Card className="glass border-destructive/40">
          <CardContent className="p-4">
            <p className="text-destructive font-medium">Could not read Square</p>
            <p className="text-muted-foreground mt-1">{error}</p>
          </CardContent>
        </Card>
      )}

      {loading && !data && <p className="text-center text-muted-foreground py-12">Reading Square…</p>}

      {data && (
        <>
          {/* KPI cards — all from Square */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <KPI icon={<DollarSign className="h-5 w-5 text-primary" />} label="Total Revenue" value={dollars(t!.totalCollectedCents)} />
            <KPI icon={<TrendingUp className="h-5 w-5 text-primary" />} label="Tickets Sold" value={String(t!.ticketsSold)} />
            <KPI icon={<BarChart3 className="h-5 w-5 text-primary" />} label="Avg / Ticket" value={dollars(t!.avgPerTicketCents)} />
            <KPI icon={<UtensilsCrossed className="h-5 w-5 text-primary" />} label="Concession Rev" value={dollars(t!.concessionRevenueCents)} />
            <KPI icon={<Users className="h-5 w-5 text-destructive" />} label="Refunds" value={`${t!.refundCount} · ${dollars(t!.refundCents)}`} />
          </div>

          {/* A silently short total is the failure mode worth shouting about. */}
          {data.meta.truncated && (
            <p className="text-destructive">
              This range has more orders than one read can cover, so the totals below are incomplete.
              Choose a shorter range.
            </p>
          )}

          {/* Revenue over time */}
          <CollapsibleSection
            id="analytics.revenue-over-time"
            title="Revenue Over Time"
            description="Gross sales, before tax and tips — the basis Square's Item Sales report uses. Total Revenue above is what was collected, so it is higher by tax and tips. Other is everything outside the four named groups, including items rung up as Uncategorized."
            defaultOpen
          >
            {revenueSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={revenueSeries}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" className="text-xs" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip formatter={(v: number) => `$${v.toFixed(2)}`} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
                  <Legend />
                  <Bar dataKey="tickets" stackId="rev" fill="hsl(var(--primary))" name="Tickets" />
                  <Bar dataKey="concessions" stackId="rev" fill="hsl(var(--chart-2))" name="Concessions" />
                  <Bar dataKey="passes" stackId="rev" fill="hsl(var(--chart-3))" name="Film passes" />
                  <Bar dataKey="rentals" stackId="rev" fill="hsl(var(--chart-4))" name="Rentals" />
                  {/* Neutral on purpose: Other is the catch-all, including
                      Uncategorized items keyed in at the till. */}
                  <Bar dataKey="other" stackId="rev" fill="hsl(var(--muted-foreground))" name="Other" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <p className="text-muted-foreground text-center py-8">No sales in this range.</p>}
          </CollapsibleSection>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Revenue by category */}
            <CollapsibleSection
              id="analytics.by-category"
              title="Revenue by Category"
              description="Gross sales by Square reporting category, largest first, split by where it was sold. Website includes sales made through this site's own box office screen and the Stand."
            >
              {categoryData.length > 0 ? (
                <div className="space-y-3">
                  {channelLegend.length > 0 && (
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Where it was sold">
                      {channelLegend.map(c => (
                        <li key={c.key} className="flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="inline-block h-3 w-3 rounded-sm"
                            style={{ background: CHANNEL_STYLE[c.key]?.color }}
                          />
                          {c.label} <span className="tabular-nums text-muted-foreground">{dollars(c.amountCents)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <RankedBars
                    rows={categoryData}
                    format={v => `$${v.toFixed(2)}`}
                    segmentColor={k => CHANNEL_STYLE[k]?.color ?? 'hsl(var(--muted-foreground))'}
                    detail={r => [r.folded?.join(', '), channelText(r)].filter(Boolean).join('\n') || null}
                  />
                </div>
              ) : <p className="text-muted-foreground text-center py-8">No sales in this range.</p>}
            </CollapsibleSection>

            {/* Genre popularity — build-sourced */}
            <CollapsibleSection
              id="analytics.genres"
              title="Genre Popularity"
              description="From this build's own ticket sales — Square does not record genre."
            >
              {genreData.length > 0 ? (
                <RankedBars rows={genreData} format={v => String(v)} />
              ) : <p className="text-muted-foreground text-center py-8">No tickets sold through this build yet.</p>}
            </CollapsibleSection>
          </div>

          {/* What is inside Square's own "Uncategorized" bucket.
              On the live account this is the largest single category, so an
              unexplained wedge would make the whole pie untrustworthy. Note
              this is no longer a diagnostic for a bug on our side: Square
              genuinely holds no category for these items, and this list is
              Square's answer to "which ones". */}
          {data.uncategorized.length > 0 && (
            <CollapsibleSection
              id="analytics.uncategorized"
              title={`What's in "Uncategorized"`}
              count={data.uncategorized.length}
              description="Items Square holds no reporting category for, largest total first. Total is everything sold of that item in the range, not the price of one."
            >
              {/* Columns, not "30× $202.00": that read as $202 each. The amount is
                  the item's total for the range, and the list is ordered by it. */}
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-muted-foreground border-b">
                  <tr>
                    <th scope="col" className="text-left font-medium py-2 pr-3">Item</th>
                    <th scope="col" className="text-right font-medium py-2 px-3">Sold</th>
                    <th scope="col" className="text-right font-medium py-2 pl-3">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.uncategorized.map((u, i) => (
                    <tr key={i} className="border-b border-border/40 last:border-0">
                      <td className="py-1.5 pr-3 break-words">{u.name}</td>
                      <td className="py-1.5 px-3 text-right tabular-nums text-muted-foreground">{u.quantity.toLocaleString()}</td>
                      <td className="py-1.5 pl-3 text-right tabular-nums">{dollars(u.amountCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CollapsibleSection>
          )}

          {/* Top performers */}
          <CollapsibleSection id="analytics.top-performers" title="Top Performers" description="Ticket revenue">
            {topPerformers.length > 0 ? (
              <RankedBars
                rows={topPerformers}
                format={v => `$${v.toFixed(2)}`}
                detail={r => {
                  const n = topPerformerCounts.get(r.name);
                  return n === undefined ? null : `${n.toLocaleString()} ${n === 1 ? 'ticket' : 'tickets'}`;
                }}
              />
            ) : <p className="text-muted-foreground text-center py-8">No ticket sales in this range.</p>}
          </CollapsibleSection>

          {/* Venue utilization — build-sourced */}
          {venueData.length > 0 && (
            <CollapsibleSection
              id="analytics.venues"
              title="Venue Utilization"
              count={venueData.length}
              description="From this build's own sales and seat counts — Square does not record capacity."
            >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={venueData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis unit="%" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip formatter={(v: number, name: string) => name === 'utilization' ? `${v}%` : v} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
                  <Bar dataKey="utilization" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CollapsibleSection>
          )}

          <p className="text-muted-foreground text-center">
            {data.meta.orders.toLocaleString()} Square orders · {data.meta.categories} categories ·{' '}
            {data.range.start} to {data.range.end} · from Square's own reports
            {data.cached && ' · cached'}
          </p>
        </>
      )}

      {/* The concession stand and every other category, from the platform's
          copy of Square rather than the Reporting API above: any range back
          to 2022, and a category opens to its items. Its own range, like
          Labor vs Sales below. */}
      <CollapsibleSection
        id="analytics.sales-by-category"
        title="Sales by Category"
        description="The concession stand, tickets, passes, rentals and the rest, for any period back to 2022. Has its own period."
      >
        <SalesReportSection />
      </CollapsibleSection>

      {/* Labor against sales, from Square Labor. It lived under the Team tab
          until Sep 2026, but it is a number you read next to revenue, not
          next to a timecard. It keeps its own weekly range: Square Labor is
          read by pay week, which is not the reporting range chosen above. */}
      <CollapsibleSection
        id="analytics.labor-vs-sales"
        title="Labor vs Sales"
        description="Labor cost against revenue by day, from Square Labor. Has its own range — pay weeks, not the reporting range above."
      >
        <LaborVsSales />
      </CollapsibleSection>
    </div>
  );
}

/**
 * A ranked, single-series bar list: name, bar, value — one row per entry.
 *
 * Plain HTML rather than a chart library's SVG axis. The SVG version drew
 * names into a fixed 160–170px strip: long show titles wrapped, were clipped
 * on the left, and when they did not fit the library silently skipped every
 * other label, so bars and names stopped lining up (reported 3 Nov 2026).
 * As rows, every bar carries its own name, long names wrap, and the text
 * follows the root font size and browser zoom like the rest of the app.
 */
function RankedBars({ rows, format, detail, segmentColor }: {
  rows: RankedRow[];
  format: (v: number) => string;
  /** Optional lines under a name, e.g. "142 tickets". Newlines start a new line. */
  detail?: (row: RankedRow) => string | null;
  /** Colour per segment key. Without it, or without segments, the bar is one hue. */
  segmentColor?: (key: string) => string;
}) {
  const max = Math.max(...rows.map(r => r.value), 0);
  return (
    <ol className="space-y-2">
      {rows.map(r => {
        const pct = max > 0 ? Math.max((r.value / max) * 100, r.value > 0 ? 1 : 0) : 0;
        const extra = detail?.(r);
        return (
          <li
            key={r.name}
            className="grid grid-cols-1 sm:grid-cols-[minmax(0,16rem)_1fr] gap-x-3 gap-y-1 items-center"
          >
            <div className="min-w-0 text-sm leading-snug">
              <span className="break-words">{r.name}</span>
              {extra && extra.split('\n').map((line, i) => (
                <span key={i} className="block text-muted-foreground">{line}</span>
              ))}
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex-1 min-w-0" aria-hidden="true">
                {segmentColor && r.segments && r.segments.length > 0 ? (
                  <div className="h-5 rounded-r overflow-hidden flex" style={{ width: `${pct}%` }}>
                    {r.segments.map(s => (
                      <div
                        key={s.key}
                        className="h-full"
                        style={{ width: `${r.value > 0 ? (s.value / r.value) * 100 : 0}%`, background: segmentColor(s.key) }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="h-5 rounded-r bg-primary" style={{ width: `${pct}%` }} />
                )}
              </div>
              <span className="text-sm tabular-nums shrink-0 w-24 text-right">{format(r.value)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function KPI({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="glass">
      <CardContent className="p-4 flex items-center gap-3">
        <div className="rounded-full bg-primary/10 p-2.5">{icon}</div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}
