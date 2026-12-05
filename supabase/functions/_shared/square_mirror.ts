// The platform's copy of Square's sales: pure mapping, Square JSON -> rows.
// BRIEF-square-sales-mirror.
//
// Every sale the theatre takes goes through Square, most of it on Square's own
// register app, which this platform never sees. square-mirror reads every order
// Square holds (back to the first, 28 Mar 2022) and keeps these rows current, so
// pass sales, door redemptions, tickets and concessions can be joined to our own
// showings and reported on without asking Square each time.
//
// Rules this file keeps:
//   - Money is integer cents, as Square sends it. Nothing here does arithmetic
//     Square has already done: every amount is copied from Square's own field.
//   - A line is keyed by (order id, line uid). Square never reuses a uid within
//     an order, so upserting the same order twice changes nothing.
//   - A return is not a negative sale on the original. Square records an
//     itemised refund as a separate return order whose `returns[]` point back
//     at the sold line; those become kind 'return' rows on the return order,
//     naming the source order and line. The original order is untouched by
//     Square and so is untouched here.
//   - Nothing is filtered out. DRAFT and CANCELED orders, failed tenders and
//     $0 lines are all kept with their state, because the questions asked of
//     this copy later ("what did Square count as a sale?") are answered by
//     filtering on state, and a row that was never stored cannot be filtered
//     back in. The definition of a recognised sale lives in SQL, in one place
//     (square_sale_lines), measured against Square's Reporting API.

export interface MirrorOrder {
  id: string;
  location_id: string | null;
  state: string;
  source_name: string | null;
  customer_id: string | null;
  reference_id: string | null;
  team_member_id: string | null;
  recipient_name: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  total_cents: number;
  tax_cents: number;
  discount_cents: number;
  tip_cents: number;
  service_charge_cents: number;
  returned_cents: number;
  /** When Square took the money: see paidAt(). Null for an unpaid order. */
  paid_at: string | null;
  version: number | null;
}

export interface MirrorLine {
  order_id: string;
  uid: string;
  kind: 'sale' | 'return';
  catalog_object_id: string | null;
  item_type: string | null;
  name: string | null;
  variation_name: string | null;
  quantity: number;
  base_price_cents: number;
  gross_sales_cents: number;
  discount_cents: number;
  tax_cents: number;
  total_cents: number;
  note: string | null;
  source_order_id: string | null;
  source_line_uid: string | null;
}

export interface MirrorTender {
  id: string;
  order_id: string;
  payment_id: string | null;
  type: string;
  status: string | null;
  amount_cents: number;
  tip_cents: number;
  card_brand: string | null;
  created_at: string | null;
}

export interface MirrorCatalogObject {
  id: string;
  type: string;
  item_id: string | null;
  name: string | null;
  variation_name: string | null;
  product_type: string | null;
  category_id: string | null;
  is_deleted: boolean;
  updated_at: string | null;
  version: number | null;
}

const money = (m: any): number => {
  const n = Number(m?.amount);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
};

const qty = (q: unknown): number => {
  const n = Number(q);
  return Number.isFinite(n) ? n : 0;
};

const str = (s: unknown): string | null => (typeof s === 'string' && s.length > 0 ? s : null);

/** The name on a pickup or in-store fulfilment, if the order carries one. */
export function recipientName(order: any): string | null {
  for (const f of order?.fulfillments ?? []) {
    const r = f?.pickup_details?.recipient ?? f?.shipment_details?.recipient ?? f?.delivery_details?.recipient ?? f?.in_store_details?.recipient;
    const name = str(r?.display_name);
    if (name) return name;
  }
  return null;
}

/**
 * Tender types whose status the order does not carry (Cash App Pay, Afterpay,
 * ACH). Their real status is the payment's, from GET /payments/{id}; the
 * function looks those up for OPEN orders and passes them in.
 */
export const STATUSLESS_TENDER_TYPES = new Set(['WALLET', 'BUY_NOW_PAY_LATER', 'BANK_ACCOUNT']);

/** Tenders whose payment the function should look up: statusless, on an OPEN order. */
export function paymentsToLookUp(order: any): string[] {
  if (order?.state !== 'OPEN') return [];
  return (order.tenders ?? [])
    .filter((t: any) => STATUSLESS_TENDER_TYPES.has(t?.type) && !t?.card_details?.status && t?.payment_id)
    .map((t: any) => t.payment_id);
}

export function mapOrder(
  order: any,
  /** Payment id -> the payment's status, for tenders the order gives no status. */
  paymentStatus: Map<string, string> = new Map(),
): { order: MirrorOrder; lines: MirrorLine[]; tenders: MirrorTender[] } {
  const id: string = order.id;
  const row: MirrorOrder = {
    id,
    location_id: str(order.location_id),
    state: str(order.state) ?? 'UNKNOWN',
    source_name: str(order.source?.name),
    customer_id: str(order.customer_id),
    reference_id: str(order.reference_id),
    team_member_id: str(order.created_by_team_member_id),
    recipient_name: recipientName(order),
    created_at: order.created_at,
    updated_at: order.updated_at ?? order.created_at,
    closed_at: str(order.closed_at),
    total_cents: money(order.total_money),
    tax_cents: money(order.total_tax_money),
    discount_cents: money(order.total_discount_money),
    tip_cents: money(order.total_tip_money),
    service_charge_cents: money(order.total_service_charge_money),
    returned_cents: money(order.return_amounts?.total_money),
    paid_at: null,
    version: Number.isFinite(Number(order.version)) ? Number(order.version) : null,
  };

  const lines: MirrorLine[] = [];
  for (const li of order.line_items ?? []) {
    if (!li?.uid) continue;
    lines.push({
      order_id: id,
      uid: li.uid,
      kind: 'sale',
      catalog_object_id: str(li.catalog_object_id),
      item_type: str(li.item_type),
      name: str(li.name),
      variation_name: str(li.variation_name),
      quantity: qty(li.quantity),
      base_price_cents: money(li.base_price_money),
      gross_sales_cents: money(li.gross_sales_money),
      discount_cents: money(li.total_discount_money),
      tax_cents: money(li.total_tax_money),
      total_cents: money(li.total_money),
      note: str(li.note),
      source_order_id: null,
      source_line_uid: null,
    });
  }
  for (const ret of order.returns ?? []) {
    for (const rl of ret?.return_line_items ?? []) {
      if (!rl?.uid) continue;
      lines.push({
        order_id: id,
        uid: rl.uid,
        kind: 'return',
        catalog_object_id: str(rl.catalog_object_id),
        item_type: str(rl.item_type),
        name: str(rl.name),
        variation_name: str(rl.variation_name),
        quantity: qty(rl.quantity),
        base_price_cents: money(rl.base_price_money),
        gross_sales_cents: money(rl.gross_return_money),
        discount_cents: money(rl.total_discount_money),
        tax_cents: money(rl.total_tax_money),
        total_cents: money(rl.total_money),
        note: str(rl.note),
        source_order_id: str(ret.source_order_id),
        source_line_uid: str(rl.source_line_item_uid),
      });
    }
  }

  const tenders: MirrorTender[] = [];
  for (const t of order.tenders ?? []) {
    if (!t?.id) continue;
    tenders.push({
      id: t.id,
      order_id: id,
      payment_id: str(t.payment_id),
      type: str(t.type) ?? 'UNKNOWN',
      status: str(t.card_details?.status) ?? str(t.other_details?.status) ?? (t.payment_id ? paymentStatus.get(t.payment_id) ?? null : null),
      amount_cents: money(t.amount_money),
      tip_cents: money(t.tip_money),
      card_brand: str(t.card_details?.card?.card_brand),
      created_at: str(t.created_at),
    });
  }

  row.paid_at = paidAt(row, tenders);
  return { order: row, lines, tenders };
}

/**
 * When Square counts an order as a sale, or null if it does not.
 *
 *   COMPLETED  always a sale, dated by its last payment (any status). A
 *              deposit-then-balance invoice counts when the balance is paid;
 *              an offline card payment that was declined later still counts,
 *              because the order completed. No payments: closed_at.
 *   OPEN       a sale once payments that went through cover the total, dated
 *              by the payment that covered it. A $0 order with nothing to pay
 *              (a 100%-discounted Square Online order) counts at created_at.
 *   otherwise  never.
 *
 * "Went through" = not FAILED, VOIDED or CANCELED, and not a NO_SALE (a drawer
 * opening). Cash App Pay / Afterpay / ACH carry no status on the order, so the
 * function reads the payment's (STATUSLESS_TENDER_TYPES).
 *
 * Found by measurement, not from the docs: with this rule, sale lines'
 * gross_sales_money by paid_at's venue-local month equals the Reporting API's
 * ItemTransactions.sales_gross_amount (RECOGNIZED) to the cent in 55 of the 57
 * months Mar 2022 – Nov 2026; every other day-level difference was traced to an
 * order. The two that remain are one $21 bar sale whose card was captured two
 * minutes after midnight on 1 Jan 2024: Square dates by card capture, which an
 * order does not carry, and a capture only lags the tender for an offline or
 * held payment. See FINDINGS-square-sales-mirror.md §2.
 */
export function paidAt(
  order: Pick<MirrorOrder, 'state' | 'total_cents' | 'created_at' | 'closed_at'>,
  tenders: Pick<MirrorTender, 'id' | 'type' | 'status' | 'amount_cents' | 'created_at'>[],
): string | null {
  const money = tenders
    .filter((t) => t.type !== 'NO_SALE' && t.created_at)
    .sort((a, b) => (a.created_at! < b.created_at! ? -1 : a.created_at! > b.created_at! ? 1 : a.id < b.id ? -1 : 1));
  if (order.state === 'COMPLETED') {
    return money.length ? money[money.length - 1].created_at! : order.closed_at ?? order.created_at;
  }
  if (order.state !== 'OPEN') return null;
  const good = money.filter((t) => t.status !== 'FAILED' && t.status !== 'VOIDED' && t.status !== 'CANCELED');
  if (order.total_cents <= 0 && !good.length) return order.created_at;
  let paid = 0;
  for (const t of good) {
    paid += t.amount_cents;
    if (paid >= order.total_cents) return t.created_at!;
  }
  return null;
}

/**
 * The item's reporting category. Square has had three places for it over the
 * years: `reporting_category` (current), `categories[]`, and the old single
 * `category_id`. The first that is set is the one Square's reports use.
 */
export function itemCategoryId(item: any): string | null {
  return str(item?.reporting_category?.id) ?? str(item?.categories?.[0]?.id) ?? str(item?.category_id);
}

/** A catalog object and, for an item, the variations nested inside it. */
export function mapCatalogObjects(o: any): MirrorCatalogObject[] {
  const out: MirrorCatalogObject[] = [];
  const self = mapCatalogObject(o);
  if (self) out.push(self);
  if (o?.type === 'ITEM') {
    for (const v of o.item_data?.variations ?? []) {
      const m = mapCatalogObject({ ...v, is_deleted: v.is_deleted || o.is_deleted });
      if (m) out.push(m);
    }
  }
  return out;
}

export function mapCatalogObject(o: any): MirrorCatalogObject | null {
  if (!o?.id || !o?.type) return null;
  const base = {
    id: o.id,
    type: o.type,
    is_deleted: Boolean(o.is_deleted),
    updated_at: str(o.updated_at),
    version: Number.isFinite(Number(o.version)) ? Number(o.version) : null,
  };
  if (o.type === 'ITEM') {
    return { ...base, item_id: null, name: str(o.item_data?.name), variation_name: null, product_type: str(o.item_data?.product_type), category_id: itemCategoryId(o.item_data) };
  }
  if (o.type === 'ITEM_VARIATION') {
    return { ...base, item_id: str(o.item_variation_data?.item_id), name: null, variation_name: str(o.item_variation_data?.name), product_type: null, category_id: null };
  }
  if (o.type === 'CATEGORY') {
    return { ...base, item_id: null, name: str(o.category_data?.name), variation_name: null, product_type: null, category_id: null };
  }
  return null;
}
