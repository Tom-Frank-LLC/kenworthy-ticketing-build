import { describe, expect, it } from 'vitest';
import { grandTotal, groupByBucket, normaliseCategoryRow, salesPeriods } from './squareSalesReport';

describe('squareSalesReport', () => {
  it('reads PostgREST numbers that arrive as strings, and an unknown bucket as other', () => {
    const r = normaliseCategoryRow({
      bucket: 'weird', category: '7 Merch', quantity: '3', gross_cents: '12345678901',
      discount_cents: 0, returned_cents: '100', net_cents: '12345678801',
    });
    expect(r).toEqual({
      bucket: 'other', category: '7 Merch', quantity: 3, gross_cents: 12345678901,
      discount_cents: 0, returned_cents: 100, net_cents: 12345678801,
    });
  });

  it('groups the stand first, largest category first, and totals each group and the whole', () => {
    const row = (bucket: string, category: string, net: number) =>
      normaliseCategoryRow({ bucket, category, quantity: 1, gross_cents: net, discount_cents: 0, returned_cents: 0, net_cents: net });
    const rows = [
      row('tickets', '6 Film Tickets', 500), row('concessions', '2 Candy', 100),
      row('concessions', '5 Popcorn', 300), row('other', 'Fall Fundraiser', 50),
    ];
    const g = groupByBucket(rows);
    expect(g.map(x => x.bucket)).toEqual(['concessions', 'tickets', 'other']);
    expect(g[0].rows.map(r => r.category)).toEqual(['5 Popcorn', '2 Candy']);
    expect(g[0].total.net_cents).toBe(400);
    expect(grandTotal(rows).net_cents).toBe(950);
  });

  it('offers today, this month, last month and each year back to 2022', () => {
    const p = salesPeriods('2026-01-15');
    expect(p.slice(0, 3)).toEqual([
      { value: 'today', label: 'Today', from: '2026-01-15', to: '2026-01-15' },
      { value: 'this-month', label: 'This month', from: '2026-01-01', to: '2026-01-15' },
      // January's last month is the previous December.
      { value: 'last-month', label: 'Last month', from: '2025-12-01', to: '2025-12-31' },
    ]);
    expect(p.slice(3).map(x => x.value)).toEqual(['2026', '2025', '2024', '2023', '2022']);
    expect(p[3].to).toBe('2026-01-15');
    expect(salesPeriods('2024-03-10')[2]).toMatchObject({ from: '2024-02-01', to: '2024-02-29' });
  });
});
