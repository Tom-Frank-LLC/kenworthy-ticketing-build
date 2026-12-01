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

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: () => ({ eq: () => ({ order: () => Promise.resolve({ data: ROWS.map(r => ({ ...r })), error: null }) }) }),
      }),
    }),
    rpc: () => Promise.resolve({ data: [], error: null }),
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
