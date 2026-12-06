// Square-side ticket sales → tickets. Pure; no I/O. See
// docs/briefs/BRIEF-rental-will-call.md, docs/briefs/BRIEF-square-sales-import.md
// and square-link-sync.
//
// Square sells our showings' catalog variations in places our platform never
// sees: the Square register app at the box office, Square Online, and payment
// links made in the dashboard. When the variation is one of ours
// (showing_square_variations), every paid line on such an order is a person
// who will turn up at that showing. This module works out exactly which
// people: one DesiredTicket per admitted person, with a stable ref so the
// importer can tell what it has already written.

import { hasTender, tenderCollected } from './transactions.ts';

export const SQUARE_LINK_SOURCE = 'Payment Links';
export const SQUARE_ONLINE_SOURCE = 'Square Online';
export const SQUARE_INVOICE_SOURCE = 'Invoices';
/**
 * Square's source.name on every order this platform creates (the website, the
 * box-office screens, the Stand). Those already have tickets; never import.
 */
export const OUR_SOURCE = 'Kenworthy Website';

/** Where a Square-side sale happened, as tickets.payment_method records it. */
export type ImportMethod = 'square_link' | 'square_online' | 'square_pos' | 'square_invoice' | 'square_other';
export const IMPORT_METHODS: readonly ImportMethod[] = [
  'square_link', 'square_online', 'square_pos', 'square_invoice', 'square_other',
];

/**
 * The payment method for an order from this Square source, or null for our own
 * orders.
 *
 * The register is only what Square marks as the register: no source at all
 * (most register orders, 4,054 of ~5,000 in Oct 2026) or "Point of Sale".
 * Every other source is named, so an invoice is an invoice and a source this
 * code has never seen is "other", never passed off as a walk-up at the counter.
 * The older names, "Square Online Store" and "Checkout Link" (payment links
 * until Nov 2025), are the same places as their successors.
 */
export function methodForSource(sourceName: string | null | undefined): ImportMethod | null {
  const name = (sourceName ?? '').trim();
  switch (name) {
    case OUR_SOURCE: return null;
    case SQUARE_LINK_SOURCE:
    case 'Checkout Link': return 'square_link';
    case SQUARE_ONLINE_SOURCE:
    case 'Square Online Store': return 'square_online';
    case SQUARE_INVOICE_SOURCE: return 'square_invoice';
    case '':
    case 'Point of Sale': return 'square_pos';
    default: return 'square_other';
  }
}

/** What a mapped variation sells: a showing, and the price tier by name ('' = untiered). */
export interface VariationTarget {
  showingId: string;
  tierName: string;
}
export type VariationMap = Map<string, string | VariationTarget>;

function targetOf(v: string | VariationTarget | undefined): VariationTarget | undefined {
  if (v === undefined) return undefined;
  return typeof v === 'string' ? { showingId: v, tierName: '' } : v;
}

export interface DesiredTicket {
  /** sq:<order id>:<line uid>:<n>, n from 1. Unique per admitted person. */
  ref: string;
  showingId: string;
  /** Price tier name from the mapping; '' when the variation is untiered. */
  tierName: string;
  method: ImportMethod;
  orderId: string;
  paymentId: string;
  /** Square customer to read the buyer's name from, when the tender names one. */
  customerId: string | null;
  /** The buyer as the order itself names them (Square Online's recipient). */
  buyerName: string | null;
  buyerEmail: string | null;
  priceCents: number;
  taxCents: number;
  createdAt: string;
}

const cents = (m: any): number => (Number.isFinite(m?.amount) ? Number(m.amount) : 0);

/**
 * Was this order actually paid for?
 *
 * A collected tender (not a declined or voided card attempt, #431) and nothing
 * left to pay. The second half also covers what the first cannot see: a
 * WALLET tender (Cash App) carries no status on the order, so a failed wallet
 * attempt would pass `hasTender` — but it leaves the whole total still due.
 */
export function orderIsPaid(order: any): boolean {
  // A DRAFT is a Square Online checkout nobody finished; a CANCELED order was
  // called off. Both can still carry a tender record.
  const state = String(order?.state ?? '').toUpperCase();
  if (state && state !== 'OPEN' && state !== 'COMPLETED') return false;
  if (!hasTender(order)) return false;
  const due = order?.net_amount_due_money;
  if (due && Number.isFinite(due.amount)) return due.amount === 0;
  return true;
}

/** Refunds Square has approved or is processing, in cents. */
export function refundedCents(order: any): number {
  return (order?.refunds ?? [])
    .filter((r: any) => ['APPROVED', 'COMPLETED', 'PENDING'].includes(String(r?.status ?? '').toUpperCase()))
    .reduce((s: number, r: any) => s + cents(r?.amount_money), 0);
}

/** Split `total` cents across `n` parts, the remainder going to the first. */
export function splitCents(total: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(total / n);
  let rem = total - base * n;
  return Array.from({ length: n }, () => base + (rem-- > 0 ? 1 : 0));
}

/** The payment that paid for the order: its first collected tender's. */
function paidTender(order: any): any | null {
  return (order?.tenders ?? []).find((t: any) => tenderCollected(t, order)) ?? null;
}

/**
 * Every person the given orders admit to one of our showings.
 *
 * `variationToShowing` maps a Square variation id to our showing id. Lines on
 * any other variation (a beer, an unmapped show) are ignored. An unpaid order
 * admits nobody. A refund takes people off: a full refund all of them, a
 * partial one the nearest whole number of tickets it covers, taken from the
 * end — Square refunds by amount, not by person, so that is the closest honest
 * reading.
 */
export function desiredTickets(orders: any[], variationToShowing: VariationMap): DesiredTicket[] {
  const out: DesiredTicket[] = [];
  for (const order of orders) {
    if (!order?.id || !orderIsPaid(order)) continue;
    const method = methodForSource(order?.source?.name);
    if (!method) continue;
    const tender = paidTender(order);
    const paymentId = tender?.payment_id ?? tender?.id;
    if (!paymentId) continue;
    const recipient = orderRecipient(order);

    const forOrder: DesiredTicket[] = [];
    for (const li of order.line_items ?? []) {
      const target = li?.catalog_object_id ? targetOf(variationToShowing.get(li.catalog_object_id)) : undefined;
      if (!target || !li?.uid) continue;
      const qty = Math.floor(Number(li.quantity));
      if (!Number.isFinite(qty) || qty <= 0) continue;
      const tax = cents(li.total_tax_money);
      const preTax = cents(li.total_money) - tax;
      const prices = splitCents(Math.max(preTax, 0), qty);
      const taxes = splitCents(Math.max(tax, 0), qty);
      for (let n = 1; n <= qty; n++) {
        forOrder.push({
          ref: `sq:${order.id}:${li.uid}:${n}`,
          showingId: target.showingId,
          tierName: target.tierName,
          method,
          orderId: order.id,
          paymentId,
          customerId: tender?.customer_id ?? order.customer_id ?? null,
          buyerName: recipient.name,
          buyerEmail: recipient.email,
          priceCents: prices[n - 1],
          taxCents: taxes[n - 1],
          createdAt: order.created_at ?? new Date().toISOString(),
        });
      }
    }
    if (!forOrder.length) continue;

    const refunded = refundedCents(order);
    if (refunded > 0) {
      if (refunded >= cents(order.total_money)) continue;
      let left = refunded;
      while (forOrder.length && left > 0) {
        const last = forOrder[forOrder.length - 1];
        const each = last.priceCents + last.taxCents;
        // Nearest whole ticket: a refund of the price without its tax still
        // means one person is no longer coming.
        if (each <= 0 || left * 2 < each) break;
        left -= each;
        forOrder.pop();
      }
    }
    out.push(...forOrder);
  }
  return out;
}

/** The buyer Square Online wrote on the order's fulfillment, if any. */
export function orderRecipient(order: any): { name: string | null; email: string | null } {
  for (const f of order?.fulfillments ?? []) {
    const r = f?.digital_details?.recipient ?? f?.pickup_details?.recipient ??
      f?.shipment_details?.recipient ?? f?.delivery_details?.recipient;
    if (!r) continue;
    const name = (r.display_name ?? '').trim() || null;
    const email = (r.email_address ?? '').trim() || null;
    if (name || email) return { name, email };
  }
  return { name: null, email: null };
}

/**
 * One returned line, from a Square return order.
 *
 * Square does not touch the original order when a register sale is refunded:
 * it creates a separate order whose `returns` name the original order and line
 * (13 such on ticket lines Aug–Dec 2026, none with `refunds` on the original).
 * So a refund is only visible by reading the return order itself.
 */
export interface ReturnLine {
  returnOrderId: string;
  returnLineUid: string;
  sourceOrderId: string;
  sourceLineUid: string;
  quantity: number;
  refundId: string | null;
}

export function returnLines(orders: any[], variationToShowing: VariationMap): ReturnLine[] {
  const out: ReturnLine[] = [];
  for (const order of orders) {
    if (!order?.id) continue;
    const refund = (order.refunds ?? []).find((r: any) =>
      ['APPROVED', 'COMPLETED', 'PENDING'].includes(String(r?.status ?? '').toUpperCase()),
    );
    // A return with no refund behind it (still pending its tender, or
    // rejected) has given nobody their money back.
    if (!refund) continue;
    for (const ret of order.returns ?? []) {
      for (const li of ret?.return_line_items ?? []) {
        if (!li?.catalog_object_id || !variationToShowing.has(li.catalog_object_id)) continue;
        const qty = Math.floor(Number(li.quantity));
        if (!ret?.source_order_id || !li?.source_line_item_uid || !li?.uid || !(qty > 0)) continue;
        out.push({
          returnOrderId: order.id,
          returnLineUid: li.uid,
          sourceOrderId: ret.source_order_id,
          sourceLineUid: li.source_line_item_uid,
          quantity: qty,
          refundId: refund?.id ?? null,
        });
      }
    }
  }
  return out;
}

/** The `n` of an import ref (sq:<order>:<line uid>:<n>), or 0. */
export function refNumber(ref: string): number {
  const n = Number(ref.slice(ref.lastIndexOf(':') + 1));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/**
 * Which rows of one sold line a return takes off.
 *
 * `rows` are every imported row for that line, whatever their status.
 * `returned` is how many of the line Square has taken back, over every return
 * order seen so far. Square returns a quantity, not a person, so the people
 * taken off are the last ones (highest n), as with a partial refund. Rows
 * already refunded count towards the returned quantity, so running this twice
 * takes nobody else off.
 */
export function rowsToReturn<T extends { square_import_ref: string | null; status: string }>(
  rows: T[],
  returned: number,
): T[] {
  const sorted = rows
    .filter((r) => r.square_import_ref)
    .sort((a, b) => refNumber(b.square_import_ref!) - refNumber(a.square_import_ref!));
  const alreadyOff = sorted.filter((r) => r.status !== 'confirmed').length;
  const more = Math.min(returned, sorted.length) - alreadyOff;
  if (more <= 0) return [];
  return sorted.filter((r) => r.status === 'confirmed').slice(0, more);
}

/**
 * Which imported rows to take back off the list.
 *
 * Only rows the sync can still judge: their Square order was in this read AND
 * their line is still on a variation we map. "Not in `desired`" alone is not
 * a refund. It is also what an order older than the read window looks like,
 * and what every order looks like the moment a showing's mapping moves to a
 * different variation. Either of those used to mark paid people refunded.
 * Rows the sync cannot judge are left as they are.
 */
export function ticketsToRemove<T extends { square_import_ref: string | null; status: string }>(
  existing: T[],
  desired: DesiredTicket[],
  orders: any[],
  variationToShowing: VariationMap,
): T[] {
  const wanted = new Set(desired.map((d) => d.ref));
  // order id -> uids of its lines that are on a mapped variation
  const judged = new Map<string, Set<string>>();
  for (const o of orders) {
    if (!o?.id) continue;
    const uids = new Set<string>();
    for (const li of o.line_items ?? []) {
      if (li?.uid && li?.catalog_object_id && variationToShowing.has(li.catalog_object_id)) uids.add(li.uid);
    }
    judged.set(o.id, uids);
  }
  return existing.filter((e) => {
    if (e.status !== 'confirmed' || !e.square_import_ref || wanted.has(e.square_import_ref)) return false;
    const parts = e.square_import_ref.split(':');
    if (parts[0] !== 'sq' || parts.length < 4) return false;
    const orderId = parts[1];
    const uid = parts.slice(2, -1).join(':');
    return judged.get(orderId)?.has(uid) ?? false;
  });
}
