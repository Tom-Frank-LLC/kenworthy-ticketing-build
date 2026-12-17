import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

/**
 * A link to a showing must land on a page, whatever became of the showing.
 *
 * The bug this guards (BRIEF-past-event-graceful): when the row could not be
 * read the page called `navigate('/')`, so a patron on a shared link arrived
 * on the home page with no sentence to say why, and the team reported the
 * links as "404s". Two states replace it, and they are different facts:
 *
 *   * the showing has passed — a real page, in its passed state, with the
 *     run's remaining dates and two ways forward;
 *   * the showing cannot be read at all — the not-found state, still with
 *     the ways forward, still not a redirect.
 *
 * The home route renders a sentinel here so a redirect is a failure the test
 * can see rather than a passing render of the wrong page.
 */

const DAY = 24 * 60 * 60 * 1000;
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

// Rows the fake client answers from, keyed by table. Tests reassign these.
let tables: Record<string, any[]> = {};

vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    const b: any = {};
    for (const m of ['select', 'eq', 'gte', 'lt', 'in', 'order', 'filter', 'limit']) {
      b[m] = () => b;
    }
    const rows = () => tables[table] ?? [];
    // `.single()` is how the page reads one row; PostgREST answers a miss with
    // `data: null` and an error, which is exactly the shape a hidden or
    // deleted showing produces through RLS.
    b.single = () =>
      Promise.resolve(
        rows().length > 0
          ? { data: rows()[0], error: null }
          : { data: null, error: { code: 'PGRST116', message: 'no rows' } },
      );
    b.maybeSingle = () => Promise.resolve({ data: rows()[0] ?? null, error: null });
    b.then = (res: any, rej: any) => Promise.resolve({ data: rows(), error: null }).then(res, rej);
    return b;
  };
  return {
    supabase: {
      from: (t: string) => builder(t),
      rpc: () => builder('__rpc__'),
    },
  };
});

vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: null }) }));

const { default: Showing } = await import('./Showing');

function renderShowing(id: string) {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/showing/${id}`]}>
        <Routes>
          <Route path="/" element={<p>HOME SENTINEL</p>} />
          <Route path="/showing/:id" element={<Showing />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );
}

const movie = { id: 'movie-1', title: 'The Gold Rush', is_active: true, duration_minutes: 95, poster_url: null };

const pastShowing = {
  id: 'showing-past',
  movie_id: 'movie-1',
  event_id: null,
  live_performance_id: null,
  start_time: iso(-3 * DAY),
  ticket_price: 9,
  is_active: false,
  requires_seat_selection: false,
  no_ticket_required: false,
  manually_sold_out: false,
  total_seats: 200,
  venue_id: null,
};

beforeEach(() => {
  tables = {};
});

describe('Showing: a link that outlives its showing', () => {
  it('renders a past showing in its passed state, with ways forward, and does not redirect', async () => {
    tables = { showings: [pastShowing], movies: [movie] };
    renderShowing('showing-past');

    expect(await screen.findByText('This showing has passed.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'The Gold Rush' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /see what.s playing now/i }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: /browse the calendar/i }).getAttribute('href')).toBe('/calendar');
    expect(screen.queryByText('HOME SENTINEL')).toBeNull();
  });

  it('renders the not-found state, not the home page, when the showing cannot be read', async () => {
    tables = { showings: [], movies: [movie] };
    renderShowing('showing-gone');

    expect(await screen.findByText(/we couldn.t find that showing/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /see what.s playing now/i }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: /browse the calendar/i }).getAttribute('href')).toBe('/calendar');
    expect(screen.queryByText('HOME SENTINEL')).toBeNull();
  });

  it('treats a readable showing whose title has been hidden as not found', async () => {
    tables = { showings: [pastShowing], movies: [] };
    renderShowing('showing-past');

    expect(await screen.findByText(/we couldn.t find that showing/i)).toBeTruthy();
    expect(screen.queryByText('This showing has passed.')).toBeNull();
    expect(screen.queryByText('HOME SENTINEL')).toBeNull();
  });
});

/**
 * A film ticketed somewhere else keeps its showing page — the date, the venue
 * and the trailer are what somebody deciding whether to go needs — and sends
 * them out for the ticket. Nothing here sells: price_ticket_order refuses the
 * sale for a stale tab, and this pins that the page never offers one.
 */
describe('Showing: a film whose tickets are not sold here', () => {
  const upcoming = {
    ...pastShowing,
    id: 'showing-soon',
    start_time: iso(3 * DAY),
    is_active: true,
  };

  it('links out for an RSVP film, in a new tab, and renders no purchase panel', async () => {
    tables = {
      showings: [upcoming],
      movies: [{ ...movie, ticket_type: 'rsvp', rsvp_url: 'https://festival.example/gold-rush' }],
    };
    renderShowing('showing-soon');

    expect(await screen.findByText('Tickets for this showing are not sold here.')).toBeTruthy();
    const link = screen.getByRole('link', { name: /get tickets/i });
    expect(link.getAttribute('href')).toBe('https://festival.example/gold-rush');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(screen.queryByRole('heading', { name: 'General Admission' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Order Summary' })).toBeNull();
    expect(screen.queryByText(/per ticket/)).toBeNull();
    expect(screen.getByText('Tickets sold elsewhere')).toBeTruthy();
  });

  it('offers nothing at all for an info-only film', async () => {
    tables = { showings: [upcoming], movies: [{ ...movie, ticket_type: 'info_only' }] };
    renderShowing('showing-soon');

    expect(await screen.findByText('Tickets for this showing are not sold here.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /get tickets/i })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'General Admission' })).toBeNull();
    expect(screen.getByText('Not ticketed')).toBeTruthy();
  });

  it('still sells an ordinary ticketed film — the default every existing row has', async () => {
    tables = { showings: [upcoming], movies: [{ ...movie, ticket_type: 'ticketed' }] };
    renderShowing('showing-soon');

    expect(await screen.findByRole('heading', { name: 'General Admission' })).toBeTruthy();
    expect(screen.queryByText('Tickets for this showing are not sold here.')).toBeNull();
  });

  it('says passed, not "sold elsewhere", once the date is behind us', async () => {
    tables = {
      showings: [pastShowing],
      movies: [{ ...movie, ticket_type: 'rsvp', rsvp_url: 'https://festival.example/gold-rush' }],
    };
    renderShowing('showing-past');

    expect(await screen.findByText('This showing has passed.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /get tickets/i })).toBeNull();
  });
});

/**
 * "Show runtime on the public page" (movies.show_runtime) is display only. The
 * badge row loses the runtime; the clock that decides "this showing has passed"
 * does not.
 */
describe('Showing: a film with its runtime hidden', () => {
  const upcoming = { ...pastShowing, id: 'showing-soon', start_time: iso(3 * DAY), is_active: true };

  it('prints the runtime by default — what every existing film does', async () => {
    tables = { showings: [upcoming], movies: [{ ...movie, show_runtime: true }] };
    renderShowing('showing-soon');

    expect(await screen.findByText('1h 35m')).toBeTruthy();
  });

  it('leaves the runtime off the page when unticked', async () => {
    tables = { showings: [upcoming], movies: [{ ...movie, show_runtime: false }] };
    renderShowing('showing-soon');

    expect(await screen.findByRole('heading', { level: 1, name: 'The Gold Rush' })).toBeTruthy();
    expect(screen.queryByText('1h 35m')).toBeNull();
    expect(screen.queryByText('1 hour 35 minutes')).toBeNull();
  });

  it('still calls a finished showing passed', async () => {
    tables = { showings: [pastShowing], movies: [{ ...movie, show_runtime: false }] };
    renderShowing('showing-past');

    expect(await screen.findByText('This showing has passed.')).toBeTruthy();
  });
});

/** An event's runtime, set once on the event, shows the same way — and hides the same way. */
describe('Showing: an event with its own runtime', () => {
  const gala = { id: 'event-1', title: 'Gala Night', is_active: true, ticket_type: 'ticketed', poster_url: null };
  const show = {
    ...pastShowing, id: 'showing-gala', movie_id: null, event_id: 'event-1',
    start_time: iso(3 * DAY), is_active: true,
  };

  it('prints it when set', async () => {
    tables = { showings: [show], events: [{ ...gala, duration_minutes: 90, show_runtime: true }] };
    renderShowing('showing-gala');
    expect(await screen.findByText('1h 30m')).toBeTruthy();
  });

  it('leaves it off when unticked', async () => {
    tables = { showings: [show], events: [{ ...gala, duration_minutes: 90, show_runtime: false }] };
    renderShowing('showing-gala');
    expect(await screen.findByRole('heading', { level: 1, name: 'Gala Night' })).toBeTruthy();
    expect(screen.queryByText('1h 30m')).toBeNull();
  });
});

/**
 * A general-admission tier with its own ticket limit (BRIEF-tier-ticket-limits):
 * the ballet's Preferred Seating block sells out before General Admission. The
 * limit comes from showing_availability's `tiers` column; the server refuses an
 * over-limit order either way, so this is about the page not offering one.
 */
describe('Showing: a tier that has sold out on its own', () => {
  const ballet = {
    ...pastShowing,
    id: 'showing-ballet',
    start_time: iso(3 * DAY),
    is_active: true,
    total_seats: 200,
  };
  const tiers = [
    { id: 'tier-ps', showing_id: 'showing-ballet', tier_name: 'Preferred Seating', price: 40, display_order: 0, is_active: true },
    { id: 'tier-ga', showing_id: 'showing-ballet', tier_name: 'General Admission', price: 25, display_order: 1, is_active: true },
  ];
  const availability = (ps: number | null, ga: number | null) => ({
    total_seats: 200, requires_seat_selection: false, held: 60, available: 140, taken_seat_ids: [],
    tiers: [
      { tier_id: 'tier-ps', max_tickets: ps === null ? null : 60, held: 60, available: ps },
      { tier_id: 'tier-ga', max_tickets: ga === null ? null : 140, held: 0, available: ga },
    ],
  });

  it('shows the full tier as closed, with no way to add it, while the other tier still sells', async () => {
    tables = { showings: [ballet], movies: [movie], showing_price_tiers: tiers, __rpc__: [availability(0, null)] };
    renderShowing('showing-ballet');

    const plusGa = await screen.findByRole('button', { name: 'One more General Admission ticket' });
    expect((plusGa as HTMLButtonElement).disabled).toBe(false);
    // "Sold out" in place of the steppers, not beside a greyed-out +.
    expect(screen.getByText('Sold out')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'One more Preferred Seating ticket' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'One fewer Preferred Seating ticket' })).toBeNull();
    // The showing itself is not sold out.
    expect(screen.queryByText('Sold Out')).toBeNull();
  });

  it('with no limit on any tier, nothing reads sold out — every showing before this change', async () => {
    tables = { showings: [ballet], movies: [movie], showing_price_tiers: tiers, __rpc__: [availability(null, null)] };
    renderShowing('showing-ballet');

    const plusPreferred = await screen.findByRole('button', { name: 'One more Preferred Seating ticket' });
    expect((plusPreferred as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText('Sold out')).toBeNull();
  });

  it('reads the whole showing sold out when every tier is, though seats remain', async () => {
    tables = { showings: [ballet], movies: [movie], showing_price_tiers: tiers, __rpc__: [availability(0, 0)] };
    renderShowing('showing-ballet');

    expect((await screen.findAllByText('Sold Out')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'One more Preferred Seating ticket' })).toBeNull();
  });
});

/**
 * The phone order bar must not sit under the Pay button.
 *
 * Its "Continue" only scrolls to the order summary. It used to stay up once the
 * buyer was there, directly beneath the card form and the Pay button, where it
 * read as the way to finish; pressing it scrolled back to the top of the
 * summary, and buyers went round that loop and left without paying (Dec 2026).
 * jsdom has no layout, so this drives the observer by hand: the page decides
 * from what the observer reports, and that decision is what is under test.
 */
describe('Showing: the phone order bar gives way to checkout', () => {
  let report: ((visible: boolean) => void) | null = null;

  beforeEach(() => {
    report = null;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          report = visible =>
            cb([{ isIntersecting: visible } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );
    return () => vi.unstubAllGlobals();
  });

  it('shows Continue while checkout is off screen and hides it while checkout is on screen', async () => {
    const upcoming = { ...pastShowing, id: 'showing-soon', start_time: iso(3 * DAY), is_active: true };
    tables = { showings: [upcoming], movies: [{ ...movie, ticket_type: 'ticketed' }] };
    renderShowing('showing-soon');

    (await screen.findByRole('button', { name: 'One more ticket' })).click();
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeTruthy();

    act(() => report!(true));
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();

    act(() => report!(false));
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });
});
