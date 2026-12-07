import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';

/**
 * The section's one job is to say how many passes sold and where, and its
 * one way to be quietly wrong is to answer a failed query with "none".
 */

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

const { PassSalesSection } = await import('./PassSalesSection');

const ROWS = [
  {
    item_id: 'R7O', item_name: 'KENWORTHY FILM PASS', first_sale: '2026-01-01', last_sale: '2026-11-30',
    sold: '405', refunded: '0', register: '365', square_online: '18', website: '10', payment_link: '12', invoice: '0',
    net_sales_cents: '2430000',
  },
  {
    item_id: 'UOA', item_name: 'Palouse French Film Festival Pass', first_sale: '2026-09-26', last_sale: '2026-10-19',
    sold: 43, refunded: 0, register: 34, square_online: 0, website: 9, payment_link: 0, invoice: 0,
    net_sales_cents: 51600,
  },
];

describe('PassSalesSection', () => {
  beforeEach(() => rpc.mockReset());

  it('asks for this calendar year and shows each pass, by channel, with a total', async () => {
    rpc.mockResolvedValue({ data: ROWS, error: null });
    render(<PassSalesSection />);
    const year = new Date().getFullYear();
    expect(rpc).toHaveBeenCalledWith('square_pass_sales', { p_from: `${year}-01-01`, p_to: `${year}-12-31` });

    const pass = (await screen.findByText('Kenworthy Film Pass')).closest('tr')!;
    expect(within(pass).getByText('405')).toBeTruthy();
    expect(within(pass).getByText('365')).toBeTruthy();
    expect(within(pass).getByText('$24,300.00')).toBeTruthy();
    expect(within(pass).getByText('Jan 1, 2026 – Nov 30, 2026')).toBeTruthy();

    // Payment links sold some, so the column shows; no invoices, so it does not.
    expect(screen.getByText('Payment link')).toBeTruthy();
    expect(screen.queryByText('Invoice')).toBeNull();

    const total = screen.getByText('Total').closest('tr')!;
    expect(within(total).getByText('448')).toBeTruthy();
    expect(within(total).getByText('$24,816.00')).toBeTruthy();
  });

  it('says a failed query failed, not that nothing sold', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Pass sales are for admins' } });
    render(<PassSalesSection />);
    expect(await screen.findByText(/Could not load pass sales — Pass sales are for admins/)).toBeTruthy();
    expect(screen.queryByText('No pass sales in this period.')).toBeNull();
  });
});
