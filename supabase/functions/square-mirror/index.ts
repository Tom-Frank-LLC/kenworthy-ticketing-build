// Keep the platform's copy of Square's sales current. BRIEF-square-sales-mirror.
//
// Called only by the schedule (pg_cron → pg_net, with the service role key, as
// square-link-sync is). Each run:
//   1. copies catalog objects Square changed since the last run (items,
//      variations, categories, deleted ones included), so every sold line can
//      be named and categorised;
//   2. copies every order Square changed since the last run, oldest change
//      first, in pages of 500, for up to a minute. The first runs work through
//      the whole history, back to Square's first order (28 Mar 2022).
//
// Each page is written by square_mirror_apply in one transaction, and the
// watermark moves only after the page is written, so a run killed part-way
// loses nothing: the next run re-reads from where the last page ended.
// Re-reading is harmless; an order is never replaced by an older copy.
//
// Reads Square, never writes to it. The mapping from Square's JSON to rows is
// _shared/square_mirror.ts, tested on its own.

import { createClient } from 'npm:@supabase/supabase-js@2.45.0';
import { json, preflight } from '../_shared/http.ts';
import { loadSquareConfig, squareFetch, type SquareConfig } from '../_shared/square.ts';
import { mapCatalogObjects, mapOrder, paymentsToLookUp, type MirrorLine, type MirrorOrder, type MirrorTender } from '../_shared/square_mirror.ts';

declare const Deno: any;

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

/** Re-read a little before the watermark: Square's updated_at is not a commit order. */
const OVERLAP_MS = 2 * 60_000;
/** A function is killed at 150 s; the schedule runs every 5 minutes. One page takes ~3-5 s. */
const BUDGET_MS = 60_000;
const ORDER_PAGE = 500;
const CATALOG_PAGE = 1000;
const MAX_CATALOG_PAGES = 30;

type Admin = any;

interface Summary {
  catalog_objects: number;
  orders_read: number;
  orders_written: number;
  lines: number;
  caught_up: boolean;
  orders_since: string | null;
  error: string | null;
}

async function syncCatalog(admin: Admin, config: SquareConfig, since: string | null, summary: Summary): Promise<string | null> {
  let cursor: string | undefined;
  let watermark = since;
  for (let page = 0; page < MAX_CATALOG_PAGES; page++) {
    const res = await squareFetch(config, '/catalog/search', {
      method: 'POST',
      body: {
        object_types: ['ITEM', 'ITEM_VARIATION', 'CATEGORY'],
        include_deleted_objects: true,
        limit: CATALOG_PAGE,
        cursor,
        ...(since ? { begin_time: new Date(new Date(since).getTime() - OVERLAP_MS).toISOString() } : {}),
      },
    });
    if (!res.ok) throw new Error('Could not read the catalog from Square');
    const objects = (res.data?.objects ?? []).flatMap(mapCatalogObjects);
    if (objects.length) {
      const { error } = await admin.rpc('square_mirror_apply_catalog', { p_objects: objects });
      if (error) throw new Error(`Writing catalog objects failed: ${error.message}`);
      summary.catalog_objects += objects.length;
      for (const o of objects) if (o.updated_at && (!watermark || o.updated_at > watermark)) watermark = o.updated_at;
    }
    cursor = res.data?.cursor;
    if (!cursor) return watermark;
  }
  // Ran out of pages: keep the old watermark so the next run starts over, not halfway.
  return since;
}

/**
 * The real status of payments whose tender on the order has none (Cash App
 * Pay, Afterpay, ACH on an OPEN order): a handful per month, 159 in all of
 * history. A failed one must not count as a sale (paidAt).
 */
async function statusesOf(config: SquareConfig, paymentIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const id of [...new Set(paymentIds)]) {
    const res = await squareFetch(config, `/payments/${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error('Could not read a payment from Square');
    const status = res.data?.payment?.status;
    if (typeof status === 'string') out.set(id, status);
  }
  return out;
}

async function syncOrders(admin: Admin, config: SquareConfig, location_ids: string[], since: string, summary: Summary) {
  const started = Date.now();
  const startAt = new Date(new Date(since).getTime() - OVERLAP_MS).toISOString();
  let cursor: string | undefined;
  let watermark = since;
  while (Date.now() - started < BUDGET_MS) {
    const res = await squareFetch(config, '/orders/search', {
      method: 'POST',
      body: {
        location_ids,
        limit: ORDER_PAGE,
        cursor,
        query: {
          filter: { date_time_filter: { updated_at: { start_at: startAt } } },
          sort: { sort_field: 'UPDATED_AT', sort_order: 'ASC' },
        },
      },
    });
    if (!res.ok) throw new Error('Could not read orders from Square');
    const raw: any[] = res.data?.orders ?? [];
    const paymentStatus = await statusesOf(config, raw.flatMap(paymentsToLookUp));
    const orders: MirrorOrder[] = [];
    const lines: MirrorLine[] = [];
    const tenders: MirrorTender[] = [];
    for (const o of raw) {
      if (!o?.id || !o?.created_at) continue;
      const m = mapOrder(o, paymentStatus);
      orders.push(m.order);
      lines.push(...m.lines);
      tenders.push(...m.tenders);
    }
    if (orders.length) {
      const { data, error } = await admin.rpc('square_mirror_apply', { p_orders: orders, p_lines: lines, p_tenders: tenders });
      if (error) throw new Error(`Writing orders failed: ${error.message}`);
      summary.orders_written += Number(data) || 0;
      summary.lines += lines.length;
    }
    summary.orders_read += raw.length;
    for (const o of raw) if (o?.updated_at && o.updated_at > watermark) watermark = o.updated_at;
    // Everything up to this page's last order is written.
    const { error } = await admin.rpc('advance_square_mirror', { p_orders_since: watermark, p_catalog_since: null });
    if (error) console.error('[square-mirror] saving the watermark failed', error);
    summary.orders_since = watermark;
    cursor = res.data?.cursor;
    if (!cursor) {
      summary.caught_up = true;
      return;
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return preflight();

  // The schedule is the only caller. verify_jwt accepts the public anon key, so
  // the gate is this comparison.
  const bearer = (req.headers.get('Authorization') ?? '').replace('Bearer ', '').trim();
  if (!SERVICE_ROLE_KEY || bearer !== SERVICE_ROLE_KEY) return json({ error: 'Not allowed' }, 401);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const square = loadSquareConfig();
  if (!square.ok) return json({ error: square.error }, 500);
  const config = square.config;

  const summary: Summary = { catalog_objects: 0, orders_read: 0, orders_written: 0, lines: 0, caught_up: false, orders_since: null, error: null };
  try {
    const { data: state, error } = await admin.from('square_mirror_state').select('orders_since, catalog_since').eq('id', true).maybeSingle();
    if (error || !state) throw new Error('Could not read square_mirror_state');

    const catalogSince = await syncCatalog(admin, config, state.catalog_since, summary);
    if (catalogSince && catalogSince !== state.catalog_since) {
      await admin.rpc('advance_square_mirror', { p_orders_since: null, p_catalog_since: catalogSince });
    }

    const locs = await squareFetch(config, '/locations');
    if (!locs.ok) throw new Error('Could not read Square locations');
    const location_ids: string[] = (locs.data?.locations ?? []).map((l: any) => l.id).filter(Boolean);
    if (location_ids.length) await syncOrders(admin, config, location_ids, state.orders_since, summary);
    else summary.caught_up = true;
  } catch (e) {
    summary.error = e instanceof Error ? e.message : String(e);
    console.error('[square-mirror]', summary.error);
  }

  await admin.rpc('record_square_mirror_run', { p_summary: summary });
  return json(summary, summary.error ? 502 : 200);
});
