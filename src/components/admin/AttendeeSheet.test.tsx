import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

/**
 * Checking a ticket holder in from the list. A Square payment-link buyer has no
 * QR to scan, so tapping their name (or "Check in") is the only way in. Every
 * check-in can be undone, because a tap on a list can land on the wrong row.
 */

const ROWS = [
  {
    id: 't1', status: 'confirmed', purchased_at: '2026-11-21T18:00:00Z', scanned_at: null,
    total_price: 12, payment_method: 'square_link', comp_recipient_name: 'Rita Moreno',
    comp_recipient_email: 'rita@x.test', seats: null, showings: { start_time: '2026-12-12T22:00:00Z' },
  },
  {
    id: 't2', status: 'confirmed', purchased_at: '2026-11-22T18:00:00Z', scanned_at: '2026-12-12T21:40:00Z',
    total_price: 12, payment_method: 'card', comp_recipient_name: 'Sam Lee',
    comp_recipient_email: 'sam@x.test', seats: null, showings: { start_time: '2026-12-12T22:00:00Z' },
  },
];

// Rows for one test to use in place of ROWS.
let rowsOverride: Record<string, unknown>[] | null = null;
// What square_door_admissions answers (pass holders let in on the Square register).
let doorRows: Record<string, unknown>[] = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: () => ({ eq: () => ({ order: () => Promise.resolve({ data: (rowsOverride ?? ROWS).map(r => ({ ...r })), error: null }) }) }),
      }),
    }),
    rpc: (name: string) => Promise.resolve({ data: name === 'square_door_admissions' ? doorRows : [], error: null }),
  },
}));
vi.mock('@/lib/fetchAllRows', () => ({ fetchAllRows: () => Promise.resolve({ data: [], error: null }) }));
vi.mock('@/lib/squareLinkSync', () => ({
  syncSquareLinkSales: () => new Promise(() => {}),
  refusalMessage: () => null,
  syncChangedList: () => false,
}));

const checkIn = vi.fn();
const undo = vi.fn();
vi.mock('@/lib/listCheckIn', () => ({
  checkInFromList: (id: string) => checkIn(id),
  undoCheckInFromList: (id: string) => undo(id),
}));

const toastSuccess = vi.fn();
const toastPlain = vi.fn();
vi.mock('sonner', () => {
  const t = Object.assign((...a: unknown[]) => toastPlain(...a), {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: vi.fn(),
    warning: vi.fn(),
  });
  return { toast: t };
});

import { AttendeeSheet } from './AttendeeSheet';

const open = () =>
  render(<AttendeeSheet open onOpenChange={() => {}} title="Nutcracker" showingIds={['s1']} capacity={300} />);

const rowOf = (name: string) => screen.getByText(name).closest('tr')!;

beforeEach(() => {
  rowsOverride = null;
  doorRows = [];
  checkIn.mockReset().mockResolvedValue({ checkedIn: true, scannedAt: '2026-12-12T21:55:00Z', problem: null });
  undo.mockReset().mockResolvedValue({ checkedIn: false, scannedAt: null, problem: null });
  toastSuccess.mockReset();
  toastPlain.mockReset();
});

describe('checking in from the ticket holders list', () => {
  it('checks a payment-link buyer in when their name is tapped', async () => {
    open();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Check in Rita Moreno' }))[0]);
    await waitFor(() => expect(checkIn).toHaveBeenCalledWith('t1'));
    // The row now shows the time, and the name is no longer a button.
    await waitFor(() => expect(within(rowOf('Rita Moreno')).queryByRole('button', { name: /^Check in/ })).toBeNull());
    expect(screen.getByText('2 checked in')).toBeTruthy();
    expect(toastSuccess.mock.calls[0][0]).toBe('Checked in Rita Moreno');
  });

  it('checks in from the Check in button in the status column too', async () => {
    open();
    await screen.findByText('Rita Moreno');
    const buttons = within(rowOf('Rita Moreno')).getAllByRole('button', { name: 'Check in Rita Moreno' });
    expect(buttons).toHaveLength(2); // the name, and the status button
    fireEvent.click(buttons[1]);
    await waitFor(() => expect(checkIn).toHaveBeenCalledWith('t1'));
  });

  it('undoes a check-in when the time is tapped, and offers it back', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: /Undo check-in for Sam Lee/ }));
    await waitFor(() => expect(undo).toHaveBeenCalledWith('t2'));
    await waitFor(() => expect(screen.getByText('0 checked in')).toBeTruthy());
    expect(toastPlain.mock.calls[0][0]).toBe('Sam Lee is no longer checked in');
  });

  it('leaves the row alone when the check-in is refused', async () => {
    checkIn.mockResolvedValue({ checkedIn: false, scannedAt: null, problem: 'Your account cannot check tickets in.' });
    open();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Check in Rita Moreno' }))[0]);
    await waitFor(() => expect(checkIn).toHaveBeenCalled());
    expect(screen.getByText('1 checked in')).toBeTruthy();
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});

describe('ticket types on the ticket holders list', () => {
  const holder = (id: string, name: string, tier: { tier_name: string; display_order: number; max_tickets?: number | null } | null) => ({
    ...ROWS[0], id, comp_recipient_name: name, payment_method: 'online', showing_price_tiers: tier,
  });
  const GA = { tier_name: 'General Admission', display_order: 0 };
  const PREF = { tier_name: 'Preferred Seating', display_order: 1 };

  it('shows each holder\'s type and how many of each', async () => {
    rowsOverride = [holder('a', 'Ann', PREF), holder('b', 'Bo', GA), holder('c', 'Cy', GA), holder('d', 'Di', null)];
    open();
    await screen.findByText('Ann');
    expect(screen.getByRole('columnheader', { name: 'Ticket type' })).toBeTruthy();
    expect(within(rowOf('Ann')).getByText('Preferred Seating')).toBeTruthy();
    expect(within(rowOf('Bo')).getByText('General Admission')).toBeTruthy();
    // Bought before the show had types: said plainly, not guessed.
    expect(within(rowOf('Di')).getByText('No type')).toBeTruthy();
    expect(screen.getByText('General Admission: 2')).toBeTruthy();
    expect(screen.getByText('Preferred Seating: 1')).toBeTruthy();
    expect(screen.getByText('No type: 1')).toBeTruthy();
  });

  it('says when a type is sold out on a one-show list', async () => {
    const PREMIUM = { tier_name: 'Premium', display_order: 1, max_tickets: 2 };
    rowsOverride = [holder('a', 'Ann', PREMIUM), holder('b', 'Bo', PREMIUM), holder('c', 'Cy', GA)];
    open();
    await screen.findByText('Ann');
    expect(screen.getByText('Premium: 2 of 2 · Sold out')).toBeTruthy();
    expect(screen.getByText('General Admission: 1')).toBeTruthy();
  });

  it('leaves the column out for a show with one kind of ticket', async () => {
    rowsOverride = [holder('a', 'Ann', null), holder('b', 'Bo', null)];
    open();
    await screen.findByText('Ann');
    expect(screen.queryByRole('columnheader', { name: 'Ticket type' })).toBeNull();
    expect(screen.queryByText(/No type/)).toBeNull();
  });
});

// BRIEF-square-sales-mirror piece 3: pass holders let in at the door on the
// Square register are people, not seats, so they sit beside the seat count.
describe('pass holders admitted at the door', () => {
  it('shows them beside the seats sold, by pass, and never adds them to the seats', async () => {
    doorRows = [
      { showing_id: 's1', item_name: 'Kenworthy Film Pass Redeemed', admitted: 7 },
      { showing_id: 's1', item_name: 'Free Film Redeemed', admitted: '2' },
    ];
    open();
    expect(await screen.findByText('+ 9 on a pass at the door')).toBeTruthy();
    expect(screen.getByText(/Kenworthy Film Pass 7 · Free Film 2/)).toBeTruthy();
    expect(screen.getByText('2 of 300 seats sold')).toBeTruthy();
  });

  it('says nothing when none were admitted that way', async () => {
    open();
    await screen.findByText('Rita Moreno');
    expect(screen.queryByText(/on a pass at the door/)).toBeNull();
  });
});
