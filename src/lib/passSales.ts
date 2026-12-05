/**
 * Film-pass sales as Square recorded them (BRIEF-square-sales-mirror, piece 2).
 *
 * Read from the platform's copy of Square (`square_pass_sales` RPC), which
 * holds every pass sale since Square's first order in March 2022, whether it
 * was rung on the register, bought on Square Online, paid by payment link or
 * bought on this website. The platform's own pass orders are only the last of
 * those, so this, not `film_pass_orders`, is the answer to "how many passes
 * did we sell?".
 */

export interface PassSalesRow {
  item_id: string;
  item_name: string;
  first_sale: string | null;
  last_sale: string | null;
  sold: number;
  refunded: number;
  register: number;
  square_online: number;
  website: number;
  payment_link: number;
  invoice: number;
  net_sales_cents: number;
}

/** A period the section can show: a calendar year, or everything. */
export interface PassSalesPeriod {
  value: string;
  label: string;
  from: string | null;
  to: string | null;
}

/** The first year Square holds any sale for (first order 28 Mar 2022). */
export const FIRST_SQUARE_YEAR = 2022;

/** Each calendar year from this one back to 2022, then all time. */
export function passSalesPeriods(currentYear: number): PassSalesPeriod[] {
  const years: PassSalesPeriod[] = [];
  for (let y = currentYear; y >= FIRST_SQUARE_YEAR; y--) {
    years.push({ value: String(y), label: String(y), from: `${y}-01-01`, to: `${y}-12-31` });
  }
  years.push({ value: 'all', label: 'All time (since 2022)', from: null, to: null });
  return years;
}

/** PostgREST sends numeric and bigint as JSON numbers, or as strings when large. */
export function normalisePassSalesRow(r: Record<string, unknown>): PassSalesRow {
  const n = (v: unknown) => {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  };
  return {
    item_id: String(r.item_id ?? ''),
    item_name: String(r.item_name ?? ''),
    first_sale: (r.first_sale as string | null) ?? null,
    last_sale: (r.last_sale as string | null) ?? null,
    sold: n(r.sold),
    refunded: n(r.refunded),
    register: n(r.register),
    square_online: n(r.square_online),
    website: n(r.website),
    payment_link: n(r.payment_link),
    invoice: n(r.invoice),
    net_sales_cents: n(r.net_sales_cents),
  };
}

export type PassSalesTotals = Omit<PassSalesRow, 'item_id' | 'item_name' | 'first_sale' | 'last_sale'>;

export function passSalesTotals(rows: PassSalesRow[]): PassSalesTotals {
  const t: PassSalesTotals = {
    sold: 0, refunded: 0, register: 0, square_online: 0, website: 0, payment_link: 0, invoice: 0, net_sales_cents: 0,
  };
  for (const r of rows) {
    t.sold += r.sold;
    t.refunded += r.refunded;
    t.register += r.register;
    t.square_online += r.square_online;
    t.website += r.website;
    t.payment_link += r.payment_link;
    t.invoice += r.invoice;
    t.net_sales_cents += r.net_sales_cents;
  }
  return t;
}

/**
 * Square's item names are mostly upper case ("KENWORTHY FILM PASS"), as the
 * register shows them. Title-cased for reading; names already in mixed case
 * are left alone.
 */
const ACRONYMS = new Set(['met', 'hd', 'kpac', 'fff', 'pfff']);

export function passDisplayName(name: string): string {
  if (name !== name.toUpperCase()) return name;
  const small = new Set(['a', 'an', 'and', 'in', 'of', 'the', 'on', 'at', 'to']);
  return name
    .toLowerCase()
    .split(' ')
    .map((w, i) => {
      if (i > 0 && small.has(w)) return w;
      // Acronyms Square's pass names use stay upper case ("MET", "HD:").
      if (ACRONYMS.has(w.replace(/[^a-z]/g, ''))) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

export function formatCents(cents: number): string {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}
