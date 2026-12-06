// Bring Square-side ticket sales onto our ticket list.
// BRIEF-rental-will-call (payment links) and BRIEF-square-sales-import (all of it).
//
// Square sells our showings' variations in three places our platform never
// sees: the Square register app at the box office, Square Online, and payment
// links made in the dashboard. Until this ran, none of those sales were in
// `tickets`, so every sold count, tier limit and capacity check counted website
// sales only (the Nutcracker 20 Dec 1 PM Preferred tier read 52 of 56 while
// Square had sold 65). This function reads those orders from Square and makes
// the `tickets` rows: confirmed, at the price Square charged (enforce_ticket_
// pricing keeps it for these rows), labelled by where they were sold:
//   square_pos     the Square register         ("Square register")
//   square_online  Square Online               ("Square Online")
//   square_link    a dashboard payment link    ("Payment link")
//   square_invoice a Square invoice            ("Square invoice")
//   square_other   any source not named above  ("Square (other)")
// The register is only orders with no source or "Point of Sale"
// (methodForSource), so an invoice is never passed off as a walk-up.
//
// Two callers:
//   - the schedule (pg_cron → pg_net, service role key): reads every order
//     Square changed since the last run, oldest first, in time-boxed batches.
//     The first runs work through history back to SYNC_EPOCH.
//   - staff (POST { showing_ids }): the same incremental read, shorter, so a
//     list someone is looking at is current; plus the original payment-link
//     read for those showings, which also catches orders sold before a
//     variation was linked to the showing (a rental's existing Square item).
//
// - Only showings whose variations are in showing_square_variations take part.
//   That mapping is what makes the match exact; nothing here guesses by name.
// - Our own orders (source "Kenworthy Website") are never imported, and as a
//   second guard nor is any order whose payment is already on one of our
//   tickets.
// - Idempotent: every admitted person has a square_import_ref, unique in the
//   table, so running this twice, or from two places at once, adds nothing.
// - Refunds take people back off: an order Square cancelled or refunded in
//   full (ticketsToRemove), and an itemised return, which Square records as a
//   separate return order (square_ticket_returns, rowsToReturn).
// - These rows record sales that already happened, so the database does not
//   hold them to a tier limit, capacity, or the showing having passed. A row
//   it still refuses is reported back with the database's sentence. Never
//   dropped silently: those are people who have already paid.
//
// Reads Square, never writes to it.

import { createClient } from 'npm:@supabase/supabase-js@2.45.0';
import { corsHeaders, json, preflight } from '../_shared/http.ts';
import { requireRole } from '../_shared/callers.ts';
import { loadSquareConfig, squareFetch, type SquareConfig } from '../_shared/square.ts';
import {
  type DesiredTicket,
  desiredTickets,
  OUR_SOURCE,
  type ReturnLine,
  returnLines,
  rowsToReturn,
  SQUARE_LINK_SOURCE,
  ticketsToRemove,
  type VariationTarget,
} from '../_shared/square_link.ts';

declare const Deno: any;

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

/** How far back a payment link can have started selling a showing. */
const LOOKBACK_DAYS = 180;
const MAX_ORDER_PAGES = 20;
const MAX_SHOWINGS = 50;
/** Where the first scheduled run starts: Tom asked for history back to August 2026. */
const SYNC_EPOCH = '2026-08-01T00:00:00Z';
/** Re-read a little before the watermark: Square's updated_at is not a commit order. */
const OVERLAP_MS = 2 * 60_000;
/** Time boxes. A function is killed at 150 s; the schedule runs every 5 minutes. */
const MACHINE_BUDGET_MS = 60_000; // + one page's work (~20-50 s on a backfill page)
const STAFF_BUDGET_MS = 15_000;
const PAGE = 500;

interface Refusal {
  showing_id: string;
  square_order_id: string;
  tickets: number;
  reason: string;
}

interface Totals {
  orders_read: number;
  imported: number;
  removed: number;
  returned: number;
  refused: Refusal[];
}

// The service-role client. Untyped, as in the other functions: there are no
// generated database types on the Deno side.
type Admin = any;

// ---------------------------------------------------------------------------
// Reading Square
// ---------------------------------------------------------------------------

async function locationIds(config: SquareConfig): Promise<string[] | null> {
  const locs = await squareFetch(config, '/locations');
  if (!locs.ok) return null;
  return (locs.data?.locations ?? []).map((l: any) => l.id).filter(Boolean);
}

async function paymentLinkOrders(config: SquareConfig, location_ids: string[]): Promise<{ orders: any[]; truncated: boolean; error?: string }> {
  const startAt = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
  const orders: any[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await squareFetch(config, '/orders/search', {
      method: 'POST',
      body: {
        location_ids,
        limit: PAGE,
        cursor,
        query: {
          filter: {
            source_filter: { source_names: [SQUARE_LINK_SOURCE] },
            date_time_filter: { created_at: { start_at: startAt } },
          },
          sort: { sort_field: 'CREATED_AT', sort_order: 'ASC' },
        },
      },
    });
    if (!res.ok) return { orders, truncated: false, error: 'Could not read payment-link orders from Square' };
    orders.push(...(res.data?.orders ?? []));
    cursor = res.data?.cursor;
    pages++;
  } while (cursor && pages < MAX_ORDER_PAGES);
  return { orders, truncated: Boolean(cursor) };
}

/** The buyer, from the order's own recipient, the Square customer, or the payment. */
async function buyerOf(config: SquareConfig, t: DesiredTicket): Promise<{ name: string | null; email: string | null }> {
  if (t.buyerName || t.buyerEmail) return { name: t.buyerName, email: t.buyerEmail };
  // A register sale names nobody unless the cashier attached a customer, and
  // there are thousands of them: no Square calls for an anonymous walk-up.
  if (t.method === 'square_pos' && !t.customerId) return { name: null, email: null };

  let customerId = t.customerId;
  let email: string | null = null;
  let billingName: string | null = null;
  if (t.method !== 'square_pos') {
    const pay = await squareFetch(config, `/payments/${encodeURIComponent(t.paymentId)}`);
    if (pay.ok) {
      const p = pay.data?.payment ?? {};
      customerId = customerId ?? p.customer_id ?? null;
      email = p.buyer_email_address ?? null;
      const b = p.billing_address ?? {};
      billingName = [b.first_name, b.last_name].filter(Boolean).join(' ') || null;
    }
  }
  if (customerId) {
    const c = await squareFetch(config, `/customers/${encodeURIComponent(customerId)}`);
    const cu = c.ok ? c.data?.customer ?? {} : {};
    const name = [cu.given_name, cu.family_name].filter(Boolean).join(' ') || null;
    return { name: name ?? billingName, email: email ?? cu.email_address ?? null };
  }
  return { name: billingName, email };
}

// ---------------------------------------------------------------------------
// Our side
// ---------------------------------------------------------------------------

/** Every mapped variation, paged (PostgREST caps a select at 1000 rows silently). */
async function loadVariationMap(admin: Admin, showingIds?: string[]): Promise<Map<string, VariationTarget> | null> {
  const map = new Map<string, VariationTarget>();
  for (let from = 0; ; from += 1000) {
    let q = admin.from('showing_square_variations').select('showing_id, tier_name, square_variation_id').order('id').range(from, from + 999);
    if (showingIds) q = q.in('showing_id', showingIds);
    const { data, error } = await q;
    if (error) return null;
    for (const m of data ?? []) {
      map.set(m.square_variation_id as string, { showingId: m.showing_id as string, tierName: (m.tier_name as string) ?? '' });
    }
    if (!data || data.length < 1000) break;
  }
  return map;
}

function chunks<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

/** All ticket rows carrying any of these Square payment ids. */
async function ticketsForPayments(admin: Admin, paymentIds: string[]): Promise<any[] | null> {
  const rows: any[] = [];
  for (const ids of chunks([...new Set(paymentIds)], 150)) {
    const { data, error } = await admin
      .from('tickets')
      .select('id, square_import_ref, status, square_payment_id, order_token, payment_method')
      .in('square_payment_id', ids);
    if (error) return null;
    rows.push(...(data ?? []));
  }
  return rows;
}

/** tier name → tier id, per showing, for the showings these tickets land on. */
async function tierIds(admin: Admin, showingIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const ids of chunks([...new Set(showingIds)], 150)) {
    const { data } = await admin.from('showing_price_tiers').select('id, showing_id, tier_name').in('showing_id', ids);
    for (const t of data ?? []) out.set(`${t.showing_id}|${t.tier_name}`, t.id as string);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Applying one batch of orders
// ---------------------------------------------------------------------------

async function applyOrders(
  admin: Admin,
  config: SquareConfig,
  orders: any[],
  variations: Map<string, VariationTarget>,
  totals: Totals,
): Promise<string | null> {
  totals.orders_read += orders.length;
  // Our own orders never become imports, whatever else is true of them.
  const theirs = orders.filter((o) => (o?.source?.name ?? '').trim() !== OUR_SOURCE);
  const desiredAll = desiredTickets(theirs, variations);

  const paymentIds = [
    ...desiredAll.map((d) => d.paymentId),
    ...theirs.flatMap((o) => (o.tenders ?? []).map((t: any) => t.payment_id ?? t.id)).filter(Boolean),
  ];
  const existing = paymentIds.length ? await ticketsForPayments(admin, paymentIds) : [];
  if (existing === null) return 'Could not read existing tickets';

  // Second guard: a payment one of our own sales already recorded.
  const ourPayments = new Set(existing.filter((e) => !e.square_import_ref).map((e) => e.square_payment_id));
  const desired = desiredAll.filter((d) => !ourPayments.has(d.paymentId));
  const imported = existing.filter((e) => e.square_import_ref);
  const existingRefs = new Set(imported.map((e) => e.square_import_ref));

  // Taken back off: cancelled or refunded on the order itself.
  const toRemove = ticketsToRemove(imported, desired, theirs, variations);
  if (toRemove.length) {
    const { data, error } = await admin
      .from('tickets')
      .update({ status: 'refunded', refunded_at: new Date().toISOString() })
      .in('id', toRemove.map((e) => e.id))
      .select('id');
    if (error) console.error('[square-link-sync] refund update failed', error);
    totals.removed += data?.length ?? 0;
  }

  // Added: in Square's list, not yet on ours. One Square order at a time, so
  // its rows share an order_token (tickets_payment_belongs_to_one_order) and the
  // database accepts or refuses them together.
  const byOrder = new Map<string, DesiredTicket[]>();
  for (const d of desired) {
    if (existingRefs.has(d.ref)) continue;
    byOrder.set(d.orderId, [...(byOrder.get(d.orderId) ?? []), d]);
  }
  const tiers = byOrder.size ? await tierIds(admin, [...byOrder.values()].flat().map((t) => t.showingId)) : new Map();

  for (const [orderId, tickets] of byOrder) {
    const first = tickets[0];
    const buyer = await buyerOf(config, first);
    const orderToken =
      imported.find((e) => e.square_payment_id === first.paymentId)?.order_token ?? crypto.randomUUID();

    const { data, error } = await admin
      .from('tickets')
      .insert(tickets.map((t) => ({
        showing_id: t.showingId,
        tier_id: t.tierName ? tiers.get(`${t.showingId}|${t.tierName}`) ?? null : null,
        payment_method: t.method,
        status: 'confirmed',
        price: t.priceCents / 100,
        tax_amount: t.taxCents / 100,
        square_payment_id: t.paymentId,
        square_import_ref: t.ref,
        order_token: orderToken,
        purchased_at: t.createdAt,
        comp_recipient_name: buyer.name,
        comp_recipient_email: buyer.email,
      })))
      .select('id');

    if (error) {
      // 23505: another run imported this order a moment ago. Not a refusal.
      if (error.code === '23505') continue;
      const perShowing = new Map<string, number>();
      for (const t of tickets) perShowing.set(t.showingId, (perShowing.get(t.showingId) ?? 0) + 1);
      for (const [showing_id, n] of perShowing) {
        totals.refused.push({ showing_id, square_order_id: orderId, tickets: n, reason: error.message });
      }
      console.error('[square-link-sync] insert refused', orderId, error.code, error.message);
      continue;
    }
    totals.imported += data?.length ?? 0;
  }

  // Itemised returns: Square's separate return orders.
  const returns = returnLines(theirs, variations);
  if (returns.length) await recordReturns(admin, returns);
  // Reconcile every line a return touched, and every line just imported (its
  // return may have been read in an earlier batch than the sale).
  const lines = new Set<string>([
    ...returns.map((r) => `${r.sourceOrderId}:${r.sourceLineUid}`),
    ...[...byOrder.values()].flat().map((t) => t.ref.split(':').slice(1, -1).join(':')),
  ]);
  if (lines.size) totals.returned += await reconcileReturns(admin, [...lines]);
  return null;
}

async function recordReturns(admin: Admin, returns: ReturnLine[]) {
  const { error } = await admin.from('square_ticket_returns').upsert(
    returns.map((r) => ({
      return_order_id: r.returnOrderId,
      return_line_uid: r.returnLineUid,
      source_order_id: r.sourceOrderId,
      source_line_uid: r.sourceLineUid,
      quantity: r.quantity,
      square_refund_id: r.refundId,
    })),
    { onConflict: 'return_order_id,return_line_uid', ignoreDuplicates: true },
  );
  if (error) console.error('[square-link-sync] recording returns failed', error);
}

/** Take returned people off, per sold line. Returns how many rows changed. */
async function reconcileReturns(admin: Admin, lines: string[]): Promise<number> {
  const orderIds = [...new Set(lines.map((l) => l.slice(0, l.indexOf(':'))))];
  const returned = new Map<string, { qty: number; refundId: string | null }>();
  for (const ids of chunks(orderIds, 150)) {
    const { data, error } = await admin
      .from('square_ticket_returns')
      .select('source_order_id, source_line_uid, quantity, square_refund_id')
      .in('source_order_id', ids);
    if (error) {
      console.error('[square-link-sync] reading returns failed', error);
      return 0;
    }
    for (const r of data ?? []) {
      const k = `${r.source_order_id}:${r.source_line_uid}`;
      const prev = returned.get(k);
      returned.set(k, { qty: (prev?.qty ?? 0) + Number(r.quantity), refundId: prev?.refundId ?? r.square_refund_id ?? null });
    }
  }

  let changed = 0;
  for (const line of lines) {
    const ret = returned.get(line);
    if (!ret) continue;
    const { data: rows, error } = await admin
      .from('tickets')
      .select('id, square_import_ref, status')
      .like('square_import_ref', `sq:${line}:%`);
    if (error || !rows?.length) continue;
    const off = rowsToReturn(rows as { id: string; square_import_ref: string | null; status: string }[], ret.qty);
    if (!off.length) continue;
    const { data } = await admin
      .from('tickets')
      .update({ status: 'refunded', refunded_at: new Date().toISOString(), square_refund_id: ret.refundId })
      .in('id', off.map((r) => r.id))
      .eq('status', 'confirmed')
      .select('id');
    changed += data?.length ?? 0;
  }
  return changed;
}

// ---------------------------------------------------------------------------
// The incremental read
// ---------------------------------------------------------------------------

async function incrementalSync(
  admin: Admin,
  config: SquareConfig,
  location_ids: string[],
  variations: Map<string, VariationTarget>,
  budgetMs: number,
  totals: Totals,
): Promise<{ caughtUp: boolean; since: string; error?: string }> {
  const started = Date.now();
  const { data: state } = await admin.from('square_sales_sync_state').select('since').eq('id', true).maybeSingle();
  const since: string = state?.since ?? SYNC_EPOCH;
  const startAt = new Date(new Date(since).getTime() - OVERLAP_MS).toISOString();

  let cursor: string | undefined;
  let watermark = since;
  let caughtUp = false;
  while (Date.now() - started < budgetMs) {
    const res = await squareFetch(config, '/orders/search', {
      method: 'POST',
      body: {
        location_ids,
        limit: PAGE,
        cursor,
        query: {
          filter: { date_time_filter: { updated_at: { start_at: startAt } } },
          sort: { sort_field: 'UPDATED_AT', sort_order: 'ASC' },
        },
      },
    });
    if (!res.ok) return { caughtUp: false, since: watermark, error: 'Could not read orders from Square' };
    const orders: any[] = res.data?.orders ?? [];
    const err = await applyOrders(admin, config, orders, variations, totals);
    if (err) return { caughtUp: false, since: watermark, error: err };
    // Everything up to the last order of this page is done.
    for (const o of orders) if (o?.updated_at && o.updated_at > watermark) watermark = o.updated_at;
    await saveWatermark(admin, watermark);
    cursor = res.data?.cursor;
    if (!cursor) {
      caughtUp = true;
      break;
    }
  }
  return { caughtUp, since: watermark };
}

async function saveWatermark(admin: Admin, since: string) {
  // Never backwards: two runs can overlap, and the slower must not undo the faster.
  const { error } = await admin.rpc('advance_square_sales_sync', { p_since: since });
  if (error) console.error('[square-link-sync] saving the watermark failed', error);
}

// ---------------------------------------------------------------------------

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return preflight();

  // `verify_jwt` accepts the anon key, which is public, so it is not
  // authentication. The gate is here.
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || authHeader.includes(ANON_KEY)) return json({ error: 'Staff sign-in required' }, 401);
  const bearer = authHeader.replace('Bearer ', '').trim();
  const isMachine = Boolean(SERVICE_ROLE_KEY) && bearer === SERVICE_ROLE_KEY;

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  if (!isMachine) {
    const user = await requireRole(req, admin, 'staff', {
      headers: corsHeaders,
      unauthorized: 'Staff sign-in required',
      forbidden: 'Staff access required',
    });
    if (user instanceof Response) return user;
  }

  const showingIds: string[] = Array.isArray(body.showing_ids)
    ? [...new Set(body.showing_ids.filter((s: unknown) => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s as string)))] as string[]
    : [];
  if (!isMachine && !showingIds.length) return json({ error: 'showing_ids is required' }, 400);
  if (showingIds.length > MAX_SHOWINGS) return json({ error: `At most ${MAX_SHOWINGS} showings at a time` }, 400);

  const square = loadSquareConfig();
  if (!square.ok) return json({ error: square.error }, 500);
  const config = square.config;
  const location_ids = await locationIds(config);
  if (location_ids === null) return json({ error: 'Could not read Square locations' }, 502);
  if (!location_ids.length) return json({ ok: true, imported: 0, removed: 0, returned: 0, refused: [] });

  const variations = await loadVariationMap(admin);
  if (!variations) return json({ error: 'Could not read the Square mapping' }, 500);

  const totals: Totals = { orders_read: 0, imported: 0, removed: 0, returned: 0, refused: [] };

  // 1. Everything Square changed since the last run.
  const inc = await incrementalSync(admin, config, location_ids, variations, isMachine ? MACHINE_BUDGET_MS : STAFF_BUDGET_MS, totals);

  // 2. Staff looking at particular showings: their payment-link history too,
  //    which the incremental read misses when a variation was linked after it sold.
  let truncated = false;
  let mappedShowings = 0;
  if (!isMachine) {
    const own = new Map([...variations].filter(([, t]) => showingIds.includes(t.showingId)));
    mappedShowings = new Set([...own.values()].map((t) => t.showingId)).size;
    if (own.size) {
      const fetched = await paymentLinkOrders(config, location_ids);
      if (fetched.error) return json({ error: fetched.error }, 502);
      truncated = fetched.truncated;
      const err = await applyOrders(admin, config, fetched.orders, own, totals);
      if (err) return json({ error: err }, 500);
    }
  }

  await admin.rpc('record_square_sales_sync_run', {
    p_summary: {
      caller: isMachine ? 'schedule' : 'staff',
      orders_read: totals.orders_read,
      imported: totals.imported,
      removed: totals.removed,
      returned: totals.returned,
      refused: totals.refused.length,
      caught_up: inc.caughtUp,
      error: inc.error ?? null,
    },
  });

  if (inc.error && isMachine) return json({ error: inc.error, ...totals }, 502);

  return json({
    ok: true,
    mapped_showings: mappedShowings,
    imported: totals.imported,
    removed: totals.removed + totals.returned,
    refused: totals.refused,
    truncated,
    caught_up: inc.caughtUp,
    since: inc.since,
    // A staff caller still gets the list, even if the wider read hit a snag.
    warning: inc.error ?? undefined,
  });
});

