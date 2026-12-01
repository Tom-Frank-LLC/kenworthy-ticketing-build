import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * What a host sees of their production on /host: the poster, runtime and
 * description, and the executed rental contract when one is linked.
 */

let rows: Record<string, unknown[]> = {};
let contracts: unknown[] = [];
let counts: unknown[] = [];
let types: unknown[] = [];
let attendees: unknown[] = [];
const RPC: Record<string, () => unknown[]> = {
  host_attendees: () => attendees,
  host_production_contracts: () => contracts,
  host_ticket_counts: () => counts,
  host_ticket_types: () => types,
};
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const chain: Record<string, unknown> = {
        select: () => chain, order: () => chain, in: () => chain, eq: () => chain, or: () => chain, range: () => chain,
        then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: rows[table] ?? [], error: null }).then(ok),
      };
      return chain;
    },
    rpc: (name: string) => Promise.resolve({
      data: RPC[name]?.() ?? [],
      error: null,
    }),
  },
}));
// One object for every render: the page reloads when `user` changes identity.
const AUTH = {
  user: { id: 'host_1' }, isHost: true, isAdmin: false, isStaff: false, isHostOnly: true,
  mfa: { currentLevel: 'aal1' }, loading: false,
};
vi.mock('@/lib/auth', () => ({ useAuth: () => AUTH }));
const openPdf = vi.fn();
vi.mock('@/lib/signedContractPdf', () => ({ openSignedContractPdf: (p: string) => openPdf(p) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

import HostDashboard from './HostDashboard';

const SIGNED = {
  request_id: 'req_1', event_id: 'ev_1', live_performance_id: null, movie_id: null,
  signed: true, signed_at: '2026-10-16T18:00:00Z', signed_by_name: 'Rita Renter', signed_pdf_path: 'req_1/abc.pdf',
};

beforeEach(() => {
  openPdf.mockReset();
  contracts = [];
  counts = [];
  types = [];
  attendees = [];
  rows = {
    host_event_assignments: [{ id: 'a_1', user_id: 'host_1', event_id: 'ev_1', live_performance_id: null, movie_id: null }],
    events: [{
      id: 'ev_1', title: 'Harvest Gala', description: '<p>A night of music.</p>',
      poster_url: 'https://img.example/gala.jpg', trailer_url: null, pass_processing_fee: false,
      duration_minutes: 90, show_runtime: true,
    }],
    showings: [],
  };
});

function renderPage() {
  return render(<MemoryRouter><HostDashboard /></MemoryRouter>);
}

/** The poster and synopsis are folded away until asked for. */
async function openEventInfo() {
  fireEvent.click(await screen.findByRole('button', { name: /show event info/i }));
}

describe('HostDashboard, as a host', () => {
  it('heads the page Theatre Rental Host Dashboard, with Theatre Rental in the brand colour', async () => {
    renderPage();
    const h1 = await screen.findByRole('heading', { level: 1 });
    expect(h1.textContent).toBe('Theatre Rental Host Dashboard');
    expect(screen.getByText('Theatre Rental').className).toContain('text-primary');
  });

  it('folds the event info away until asked, so the sales come first on a phone', async () => {
    renderPage();
    await screen.findByRole('button', { name: /show event info/i });
    expect(screen.queryByText('A night of music.')).toBeNull();
    await openEventInfo();
    expect(screen.getByText('A night of music.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /hide event info/i })).toBeTruthy();
  });

  it('shows the poster, the runtime and the description', async () => {
    renderPage();
    await openEventInfo();
    const poster = await screen.findByRole('img', { name: 'Poster for Harvest Gala' });
    expect(poster.getAttribute('src')).toBe('https://img.example/gala.jpg');
    expect(screen.getByText('1 hour 30 minutes')).toBeTruthy();
    expect(screen.getByText('A night of music.')).toBeTruthy();
  });

  it('leaves the runtime out when the production hides it', async () => {
    (rows.events[0] as Record<string, unknown>).show_runtime = false;
    renderPage();
    await openEventInfo();
    await screen.findByText('A night of music.');
    expect(screen.queryByText('1 hour 30 minutes')).toBeNull();
  });

  it('shows no contract when none is linked', async () => {
    renderPage();
    await openEventInfo();
    await screen.findByText('A night of music.');
    expect(screen.queryByText(/rental contract/i)).toBeNull();
  });

  it('opens the executed contract', async () => {
    contracts = [SIGNED];
    renderPage();
    expect(await screen.findByText(/Rental contract — signed/)).toBeTruthy();
    expect(screen.getByText(/by Rita Renter/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /view signed contract/i }));
    expect(openPdf).toHaveBeenCalledWith('req_1/abc.pdf');
  });

  it('says so when the signing predates the archive and kept no file', async () => {
    contracts = [{ ...SIGNED, signed_pdf_path: null }];
    renderPage();
    expect(await screen.findByText(/ask the kenworthy for a copy/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /view signed contract/i })).toBeNull();
  });

  it('says not signed yet for a linked contract without a signature', async () => {
    contracts = [{ ...SIGNED, signed: false, signed_at: null, signed_by_name: null, signed_pdf_path: null }];
    renderPage();
    expect(await screen.findByText(/not signed yet/i)).toBeTruthy();
  });

  it("ignores another production's contract", async () => {
    contracts = [{ ...SIGNED, event_id: 'ev_other' }];
    renderPage();
    await openEventInfo();
    await screen.findByText('A night of music.');
    expect(screen.queryByText(/rental contract/i)).toBeNull();
  });
});

describe('tickets sold by type', () => {
  beforeEach(() => {
    rows.showings = [
      { id: 's1', event_id: 'ev_1', start_time: '2026-12-12T22:00:00Z', is_active: true, cancelled_at: null, ticket_price: 32 },
      { id: 's2', event_id: 'ev_1', start_time: '2026-12-13T01:00:00Z', is_active: true, cancelled_at: null, ticket_price: 32 },
    ];
    counts = [
      { showing_id: 's1', sold: 7, comps: 1, checked_in: 0 },
      { showing_id: 's2', sold: 4, comps: 0, checked_in: 0 },
    ];
    types = [
      { showing_id: 's1', ticket_type: 'Adult', discount_label: null, sold: 5 },
      { showing_id: 's1', ticket_type: 'Child', discount_label: null, sold: 2 },
      { showing_id: 's2', ticket_type: 'Adult', discount_label: null, sold: 1 },
      { showing_id: 's2', ticket_type: 'Adult', discount_label: '30% off', sold: 3 },
    ];
  });

  it('adds each type up across the showings, most sold first, beside the total', async () => {
    renderPage();
    expect(await screen.findByText('11 tickets sold')).toBeTruthy();
    const box = screen.getByText('Tickets sold by type').parentElement!;
    const lines = [...box.querySelectorAll('li')].map(li => li.textContent);
    expect(lines).toEqual(['Adult6', 'Adult (30% off)3', 'Child2']);
  });

  it('splits each showing too', async () => {
    renderPage();
    expect(await screen.findByText('Adult 5 · Child 2')).toBeTruthy();
    expect(screen.getByText('Adult (30% off) 3 · Adult 1')).toBeTruthy();
  });

  it('shows no breakdown before anything has sold', async () => {
    counts = []; types = [];
    renderPage();
    await screen.findByText('0 tickets sold');
    expect(screen.queryByText('Tickets sold by type')).toBeNull();
  });
});

describe('check-in status', () => {
  // Hosts cannot check anyone in (that is staff work at the door), so the
  // dashboard leaves check-in status out everywhere.
  beforeEach(() => {
    rows.showings = [
      { id: 's1', event_id: 'ev_1', start_time: '2026-12-12T22:00:00Z', is_active: true, cancelled_at: null, ticket_price: 32 },
    ];
    counts = [{ showing_id: 's1', sold: 2, comps: 0, checked_in: 1 }];
    attendees = [
      { ticket_id: 't1', attendee_name: 'Ada Arrived', ticket_type: 'Adult', is_comp: false, checked_in: true, purchased_at: null },
      { ticket_id: 't2', attendee_name: 'Bo Booked', ticket_type: 'Child', is_comp: false, checked_in: false, purchased_at: null },
    ];
  });

  it('is not in the totals or the showings', async () => {
    renderPage();
    await screen.findByText('2 tickets sold');
    expect(screen.getByText('2 sold')).toBeTruthy();
    expect(screen.queryByText(/checked in/i)).toBeNull();
  });

  it('is not in the ticket holder list', async () => {
    renderPage();
    const tab = await screen.findByRole('tab', { name: 'Ticket holders' });
    fireEvent.mouseDown(tab, { button: 0 });
    expect(await screen.findByText('Ada Arrived')).toBeTruthy();
    expect(screen.getByText('Bo Booked')).toBeTruthy();
    expect(screen.queryByText(/checked in/i)).toBeNull();
  });
});
