import { describe, expect, it } from 'vitest';
import { normalisePassSalesRow, passDisplayName, passSalesPeriods, passSalesTotals, formatCents } from './passSales';

describe('passSalesPeriods', () => {
  it('lists each year back to 2022, newest first, then all time', () => {
    const p = passSalesPeriods(2026);
    expect(p.map(x => x.value)).toEqual(['2026', '2025', '2024', '2023', '2022', 'all']);
    expect(p[0]).toMatchObject({ from: '2026-01-01', to: '2026-12-31' });
    expect(p[5]).toMatchObject({ from: null, to: null });
  });
});

describe('normalisePassSalesRow', () => {
  it('turns PostgREST numeric strings into numbers', () => {
    const r = normalisePassSalesRow({
      item_id: 'R7O', item_name: 'KENWORTHY FILM PASS', first_sale: '2026-01-01', last_sale: '2026-11-30',
      sold: '405', refunded: 0, register: '365', square_online: 18, website: 10, payment_link: '12', invoice: null,
      net_sales_cents: '2430000',
    });
    expect(r).toMatchObject({ sold: 405, register: 365, payment_link: 12, invoice: 0, net_sales_cents: 2430000 });
  });
});

describe('passSalesTotals', () => {
  it('adds every column', () => {
    const row = normalisePassSalesRow({ item_id: 'a', item_name: 'A', sold: 3, refunded: 1, register: 1, square_online: 1, website: 1, payment_link: 0, invoice: 0, net_sales_cents: 12000 });
    const t = passSalesTotals([row, { ...row, item_id: 'b' }]);
    expect(t).toEqual({ sold: 6, refunded: 2, register: 2, square_online: 2, website: 2, payment_link: 0, invoice: 0, net_sales_cents: 24000 });
  });
});

describe('passDisplayName', () => {
  it('title-cases Square register names', () => {
    expect(passDisplayName('KENWORTHY FILM PASS')).toBe('Kenworthy Film Pass');
    expect(passDisplayName('MET LIVE IN HD: MEMBER PASS')).toBe('MET Live in HD: Member Pass');
    expect(passDisplayName('THE HUNGER GAMES PASS')).toBe('The Hunger Games Pass');
  });
  it('leaves mixed-case names alone', () => {
    expect(passDisplayName('Palouse French Film Festival Pass')).toBe('Palouse French Film Festival Pass');
  });
});

describe('formatCents', () => {
  it('formats dollars', () => {
    expect(formatCents(810000)).toBe('$8,100.00');
  });
});
