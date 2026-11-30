// Bring Square payment-link sales onto the door list (BRIEF-rental-will-call).
//
// A payment link made in the Square dashboard sells one of our showings'
// variations without our platform seeing the sale, so the buyer was missing
// from POS Presales, the ticket-holder list and the scanner. This function
// reads those orders from Square and makes the `tickets` rows that say who is
// coming: payment_method 'square_link', confirmed, at the price Square charged
// (enforce_ticket_pricing keeps it for these rows), named from the buyer's
// Square customer record.
//
// POST { showing_ids: string[] }   staff only.
//
// - Only showings whose variations are in showing_square_variations take part.
//   That mapping is what makes the match exact; nothing here guesses by name.
// - Idempotent: every admitted person has a square_import_ref, unique in the
//   table, so running this twice — or from two tills at once — adds nothing.
// - A refund in Square takes people back off: their rows become 'refunded'.
//   Only for orders this read saw, on lines still mapped (ticketsToRemove).
// - A row the database refuses (capacity, a showing long past) is reported back
//   with the database's sentence. Never dropped silently: those are people who
//   have already paid.
//
// Reads Square, never writes to it.

import { createClient } from 'npm:@supabase/supabase-js@2.45.0';
import { corsHeaders, json, preflight } from '../_shared/http.ts';
import { requireRole } from '../_shared/callers.ts';
import { loadSquareConfig, squareFetch, type SquareConfig } from '../_shared/square.ts';
import { type DesiredTicket, desiredTickets, SQUARE_LINK_SOURCE, ticketsToRemove } from '../_shared/square_link.ts';

declare const Deno: any;

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

/** How far back a payment link can have started selling a showing. */
const LOOKBACK_DAYS = 180;
const MAX_ORDER_PAGES = 20;
const MAX_SHOWINGS = 50;

interface Refusal {
  showing_id: string;
  square_order_id: string;
  tickets: number;
  reason: string;
}

async function paymentLinkOrders(config: SquareConfig): Promise<{ orders: any[]; truncated: boolean; error?: string }> {
  const locs = await squareFetch(config, '/locations');
  if (!locs.ok) return { orders: [], truncated: false, error: 'Could not read Square locations' };
  const location_ids = (locs.data?.locations ?? []).map((l: any) => l.id).filter(Boolean);
  if (!location_ids.length) return { orders: [], truncated: false };

  const startAt = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
  const orders: any[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await squareFetch(config, '/orders/search', {
      method: 'POST',
      body: {
        location_ids,
        limit: 500,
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

/** The buyer, from the Square customer the tender names, else from the payment. */
async function buyerOf(config: SquareConfig, t: DesiredTicket): Promise<{ name: string | null; email: string | null }> {
  let customerId = t.customerId;
  let email: string | null = null;
  let billingName: string | null = null;
  const pay = await squareFetch(config, `/payments/${encodeURIComponent(t.paymentId)}`);
  if (pay.ok) {
    const p = pay.data?.payment ?? {};
    customerId = customerId ?? p.customer_id ?? null;
    email = p.buyer_email_address ?? null;
    const b = p.billing_address ?? {};
    billingName = [b.first_name, b.last_name].filter(Boolean).join(' ') || null;
  }
  if (customerId) {
    const c = await squareFetch(config, `/customers/${encodeURIComponent(customerId)}`);
    const cu = c.ok ? c.data?.customer ?? {} : {};
    const name = [cu.given_name, cu.family_name].filter(Boolean).join(' ') || null;
    return { name: name ?? billingName, email: email ?? cu.email_address ?? null };
  }
  return { name: billingName, email };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return preflight();

  // `verify_jwt` accepts the anon key, which is public, so it is not
  // authentication. The gate is here.
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || authHeader.includes(ANON_KEY)) return json({ error: 'Staff sign-in required' }, 401);

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const user = await requireRole(req, admin, 'staff', {
    headers: corsHeaders,
    unauthorized: 'Staff sign-in required',
    forbidden: 'Staff access required',
  });
  if (user instanceof Response) return user;

  const showingIds: string[] = Array.isArray(body.showing_ids)
    ? [...new Set(body.showing_ids.filter((s: unknown) => typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s as string)))] as string[]
    : [];
  if (!showingIds.length) return json({ error: 'showing_ids is required' }, 400);
  if (showingIds.length > MAX_SHOWINGS) return json({ error: `At most ${MAX_SHOWINGS} showings at a time` }, 400);

  // Which of these showings Square can sell, and under which variation.
  const { data: maps, error: mapErr } = await admin
    .from('showing_square_variations')
    .select('showing_id, square_variation_id')
    .in('showing_id', showingIds);
  if (mapErr) return json({ error: 'Could not read the Square mapping' }, 500);
  const variationToShowing = new Map<string, string>(
    (maps ?? []).map((m: any) => [m.square_variation_id as string, m.showing_id as string]),
  );
  if (!variationToShowing.size) {
    return json({ ok: true, mapped_showings: 0, imported: 0, removed: 0, refused: [] });
  }
  const mappedShowings = new Set(variationToShowing.values());

  const square = loadSquareConfig();
  if (!square.ok) return json({ error: square.error }, 500);
  const config = square.config;

  const fetched = await paymentLinkOrders(config);
  if (fetched.error) return json({ error: fetched.error }, 502);

  const desired = desiredTickets(fetched.orders, variationToShowing);

  // What is already on the list. Paged: PostgREST caps a select at 1000 rows
  // without saying so, and a sold-out weekend can pass that.
  const existing: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from('tickets')
      .select('id, square_import_ref, status, square_payment_id, order_token')
      .in('showing_id', [...mappedShowings])
      .eq('payment_method', 'square_link')
      .order('id')
      .range(from, from + 999);
    if (error) return json({ error: 'Could not read existing payment-link tickets' }, 500);
    existing.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const existingRefs = new Set(existing.map((e) => e.square_import_ref));

  // Taken back off: refunded in Square. Only rows whose order this read saw,
  // on a line still mapped; see ticketsToRemove for why "missing" is not enough.
  const toRemove = ticketsToRemove(existing, desired, fetched.orders, variationToShowing);
  let removed = 0;
  if (toRemove.length) {
    const { data, error } = await admin
      .from('tickets')
      .update({ status: 'refunded', refunded_at: new Date().toISOString() })
      .in('id', toRemove.map((e) => e.id))
      .select('id');
    if (error) console.error('[square-link-sync] refund update failed', error);
    removed = data?.length ?? 0;
  }

  // Added: in Square's list, not yet on ours. One Square order at a time, so
  // its rows share an order_token (tickets_payment_belongs_to_one_order) and the
  // database accepts or refuses them together.
  const byOrder = new Map<string, DesiredTicket[]>();
  for (const d of desired) {
    if (existingRefs.has(d.ref)) continue;
    byOrder.set(d.orderId, [...(byOrder.get(d.orderId) ?? []), d]);
  }

  let imported = 0;
  const refused: Refusal[] = [];
  for (const [orderId, tickets] of byOrder) {
    const first = tickets[0];
    const buyer = await buyerOf(config, first);
    const orderToken =
      existing.find((e) => e.square_payment_id === first.paymentId)?.order_token ?? crypto.randomUUID();

    const { data, error } = await admin
      .from('tickets')
      .insert(tickets.map((t) => ({
        showing_id: t.showingId,
        payment_method: 'square_link',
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
      // 23505: another till imported this order a moment ago. Not a refusal.
      if (error.code === '23505') continue;
      const perShowing = new Map<string, number>();
      for (const t of tickets) perShowing.set(t.showingId, (perShowing.get(t.showingId) ?? 0) + 1);
      for (const [showing_id, n] of perShowing) {
        refused.push({ showing_id, square_order_id: orderId, tickets: n, reason: error.message });
      }
      console.error('[square-link-sync] insert refused', orderId, error.code, error.message);
      continue;
    }
    imported += data?.length ?? 0;
  }

  return json({
    ok: true,
    mapped_showings: mappedShowings.size,
    imported,
    removed,
    refused,
    truncated: fetched.truncated,
  });
});
