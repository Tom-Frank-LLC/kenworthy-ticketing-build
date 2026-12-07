/**
 * Sales by category from the platform's copy of Square (BRIEF-square-sales-mirror,
 * piece 4): the concession stand, tickets, passes, rentals and the rest, for any
 * venue-local date range back to Square's first order in March 2022.
 *
 * Read through admin-only RPCs that aggregate in SQL (square_sales_by_category,
 * square_sales_by_item, square_sales_by_day), never as raw lines: PostgREST
 * cuts a select at 1000 rows without saying so.
 *
 * Categories are each item's category today. Square's own reports file a sale
 * under the category the item had when it was sold, so a month before staff
 * reorganised the categories splits differently there; totals agree.
 */

export type SalesBucket = 'tickets' | 'concessions' | 'passes' | 'rentals' | 'other';

export const BUCKET_LABELS: Record<SalesBucket, string> = {
  concessions: 'Concession stand',
  tickets: 'Tickets',
  passes: 'Film passes',
  rentals: 'Rentals',
  other: 'Other',
};

/** Display order: the stand first, since that is what this report is for. */
export const BUCKET_ORDER: SalesBucket[] = ['concessions', 'tickets', 'passes', 'rentals', 'other'];

export interface CategoryRow {
  bucket: SalesBucket;
  category: string;
  quantity: number;
  gross_cents: number;
  discount_cents: number;
  returned_cents: number;
  net_cents: number;
}

export interface ItemRow {
  item_name: string;
  quantity: number;
  gross_cents: number;
  discount_cents: number;
  returned_cents: number;
  net_cents: number;
}

export interface DayRow {
  sale_date: string;
  tickets_cents: number;
  concessions_cents: number;
  passes_cents: number;
  rentals_cents: number;
  other_cents: number;
  net_cents: number;
}

/** PostgREST sends numeric and bigint as numbers, or as strings when large. */
const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

const asBucket = (v: unknown): SalesBucket =>
  (BUCKET_ORDER as string[]).includes(String(v)) ? (v as SalesBucket) : 'other';

export function normaliseCategoryRow(r: Record<string, unknown>): CategoryRow {
  return {
    bucket: asBucket(r.bucket),
    category: String(r.category ?? 'Uncategorized'),
    quantity: n(r.quantity),
    gross_cents: n(r.gross_cents),
    discount_cents: n(r.discount_cents),
    returned_cents: n(r.returned_cents),
    net_cents: n(r.net_cents),
  };
}

export function normaliseItemRow(r: Record<string, unknown>): ItemRow {
  return {
    item_name: String(r.item_name ?? '(unnamed)'),
    quantity: n(r.quantity),
    gross_cents: n(r.gross_cents),
    discount_cents: n(r.discount_cents),
    returned_cents: n(r.returned_cents),
    net_cents: n(r.net_cents),
  };
}

export function normaliseDayRow(r: Record<string, unknown>): DayRow {
  return {
    sale_date: String(r.sale_date ?? ''),
    tickets_cents: n(r.tickets_cents),
    concessions_cents: n(r.concessions_cents),
    passes_cents: n(r.passes_cents),
    rentals_cents: n(r.rentals_cents),
    other_cents: n(r.other_cents),
    net_cents: n(r.net_cents),
  };
}

export interface BucketGroup {
  bucket: SalesBucket;
  label: string;
  rows: CategoryRow[];
  total: Omit<CategoryRow, 'bucket' | 'category'>;
}

const zero = () => ({ quantity: 0, gross_cents: 0, discount_cents: 0, returned_cents: 0, net_cents: 0 });

function add(t: Omit<CategoryRow, 'bucket' | 'category'>, r: Omit<CategoryRow, 'bucket' | 'category'>) {
  t.quantity += r.quantity;
  t.gross_cents += r.gross_cents;
  t.discount_cents += r.discount_cents;
  t.returned_cents += r.returned_cents;
  t.net_cents += r.net_cents;
}

/** Categories grouped by bucket, in BUCKET_ORDER, largest net first within each; empty buckets dropped. */
export function groupByBucket(rows: CategoryRow[]): BucketGroup[] {
  return BUCKET_ORDER.map((bucket) => {
    const inBucket = rows.filter((r) => r.bucket === bucket).sort((a, b) => b.net_cents - a.net_cents);
    const total = zero();
    for (const r of inBucket) add(total, r);
    return { bucket, label: BUCKET_LABELS[bucket], rows: inBucket, total };
  }).filter((g) => g.rows.length > 0);
}

export function grandTotal(rows: CategoryRow[]) {
  const t = zero();
  for (const r of rows) add(t, r);
  return t;
}

export interface SalesPeriod {
  value: string;
  label: string;
  from: string;
  to: string;
}

/** The first year Square holds any sale for (first order 28 Mar 2022). */
export const FIRST_SQUARE_YEAR = 2022;

/**
 * Ranges the report offers, ending today (a venue-local YYYY-MM-DD): today,
 * this month, last month, then each calendar year back to 2022.
 */
export function salesPeriods(todayKey: string): SalesPeriod[] {
  const [y, m] = todayKey.split('-').map(Number);
  const pad = (x: number) => String(x).padStart(2, '0');
  const lastDay = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const lmY = m === 1 ? y - 1 : y;
  const lmM = m === 1 ? 12 : m - 1;
  const out: SalesPeriod[] = [
    { value: 'today', label: 'Today', from: todayKey, to: todayKey },
    { value: 'this-month', label: 'This month', from: `${y}-${pad(m)}-01`, to: todayKey },
    { value: 'last-month', label: 'Last month', from: `${lmY}-${pad(lmM)}-01`, to: `${lmY}-${pad(lmM)}-${pad(lastDay(lmY, lmM))}` },
  ];
  for (let yy = y; yy >= FIRST_SQUARE_YEAR; yy--) {
    out.push({ value: String(yy), label: String(yy), from: `${yy}-01-01`, to: yy === y ? todayKey : `${yy}-12-31` });
  }
  return out;
}

export function formatCents(cents: number): string {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}
