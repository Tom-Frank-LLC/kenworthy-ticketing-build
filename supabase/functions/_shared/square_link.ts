// Square payment-link sales → door tickets. Pure; no I/O. See
// docs/briefs/BRIEF-rental-will-call.md and square-link-sync.
//
// A payment link made in the Square dashboard sells a catalog variation
// ("December 12 at 5 PM") and our platform never sees the sale. When that
// variation is one of ours (showing_square_variations), every paid line on
// such an order is a person who will turn up at that showing. This module works
// out exactly which people: one DesiredTicket per admitted person, with a
// stable ref so the importer can tell what it has already written.

import { hasTender } from './transactions.ts';

export const SQUARE_LINK_SOURCE = 'Payment Links';

export interface DesiredTicket {
  /** sq:<order id>:<line uid>:<n>, n from 1. Unique per admitted person. */
  ref: string;
  showingId: string;
  orderId: string;
  paymentId: string;
  /** Square customer to read the buyer's name from, when the tender names one. */
  customerId: string | null;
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
  return (order?.tenders ?? []).find((t: any) => {
    const s = t?.card_details?.status;
    return !(typeof s === 'string' && ['FAILED', 'VOIDED'].includes(s.toUpperCase()));
  }) ?? null;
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
export function desiredTickets(orders: any[], variationToShowing: Map<string, string>): DesiredTicket[] {
  const out: DesiredTicket[] = [];
  for (const order of orders) {
    if (!order?.id || !orderIsPaid(order)) continue;
    const tender = paidTender(order);
    const paymentId = tender?.payment_id ?? tender?.id;
    if (!paymentId) continue;

    const forOrder: DesiredTicket[] = [];
    for (const li of order.line_items ?? []) {
      const showingId = li?.catalog_object_id ? variationToShowing.get(li.catalog_object_id) : undefined;
      if (!showingId || !li?.uid) continue;
      const qty = Math.floor(Number(li.quantity));
      if (!Number.isFinite(qty) || qty <= 0) continue;
      const tax = cents(li.total_tax_money);
      const preTax = cents(li.total_money) - tax;
      const prices = splitCents(Math.max(preTax, 0), qty);
      const taxes = splitCents(Math.max(tax, 0), qty);
      for (let n = 1; n <= qty; n++) {
        forOrder.push({
          ref: `sq:${order.id}:${li.uid}:${n}`,
          showingId,
          orderId: order.id,
          paymentId,
          customerId: tender?.customer_id ?? order.customer_id ?? null,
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
  variationToShowing: Map<string, string>,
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
