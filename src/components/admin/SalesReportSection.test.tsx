import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

/**
 * Sales by category from the Square copy. Its ways to be quietly wrong: a
 * failed query read as "nothing sold", and the period's dates sent in the
 * viewer's zone rather than the venue's.
 */

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

const { SalesReportSection } = await import('./SalesReportSection');

const CATEGORIES = [
  { bucket: 'tickets', category: '6 Film Tickets', quantity: '692', gross_cents: '552400', discount_cents: 0, returned_cents: 0, net_cents: '552400' },
  { bucket: 'concessions', category: '5 Popcorn', quantity: 808, gross_cents: 353250, discount_cents: 1725, returned_cents: 0, net_cents: 351525 },
  { bucket: 'concessions', category: '4 Beer', quantity: 606, gross_cents: 370800, discount_cents: 2250, returned_cents: 0, net_cents: 368550 },
  { bucket: 'other', category: 'Fall Fundraiser', quantity: 5, gross_cents: 75000, discount_cents: 0, returned_cents: 0, net_cents: 75000 },
];

describe('SalesReportSection', () => {
  beforeEach(() => {
    rpc.mockReset();
    vi.useFakeTimers({ toFake: ['Date'] });
    // 7 PM Pacific on 31 Oct 2026: already 1 Nov in UTC.
    vi.setSystemTime(new Date('2026-11-01T02:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it("asks for this month to date in the venue's days, and shows the stand first with totals", async () => {
    rpc.mockResolvedValue({ data: CATEGORIES, error: null });
    render(<SalesReportSection />);
    expect(rpc).toHaveBeenCalledWith('square_sales_by_category', { p_from: '2026-10-01', p_to: '2026-10-31' });

    const stand = (await screen.findByText('Concession stand')).closest('tr')!;
    expect(within(stand).getByText('$7,200.75')).toBeTruthy();
    const groups = screen.getAllByRole('rowgroup').map(g => g.textContent ?? '');
    const order = ['Concession stand', 'Tickets', 'Other'].map(l => groups.findIndex(t => t.includes(l)));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Beer outsold popcorn this month, so it is listed first within the stand.
    const names = screen.getAllByRole('button').map(b => b.textContent);
    expect(names.indexOf('4 Beer')).toBeLessThan(names.indexOf('5 Popcorn'));

    const total = screen.getByText('Total').closest('tr')!;
    expect(within(total).getByText('$13,474.75')).toBeTruthy();
  });

  it('opens a category to its items', async () => {
    rpc.mockImplementation((name: string) => Promise.resolve(name === 'square_sales_by_category'
      ? { data: CATEGORIES, error: null }
      : { data: [{ item_name: 'Large Popcorn', quantity: 400, gross_cents: 240000, discount_cents: 0, returned_cents: 0, net_cents: 240000 }], error: null }));
    render(<SalesReportSection />);
    fireEvent.click(await screen.findByRole('button', { name: '5 Popcorn' }));
    expect(await screen.findByText('Large Popcorn')).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('square_sales_by_item', { p_from: '2026-10-01', p_to: '2026-10-31', p_category: '5 Popcorn' });
    expect(screen.getByRole('button', { name: '5 Popcorn' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('says the query failed, rather than that nothing sold', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Sales reports are for admins' } });
    render(<SalesReportSection />);
    expect(await screen.findByText(/Could not load sales — Sales reports are for admins/)).toBeTruthy();
    expect(screen.queryByText('No sales in this period.')).toBeNull();
  });
});
