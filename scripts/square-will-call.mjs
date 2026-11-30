#!/usr/bin/env node
// READ-ONLY: a will-call list from Square Payment Links ticket sales.
//
// Written for BRIEF-rental-will-call. Payment links made in the Square
// dashboard sell catalog variations ("December 12 at 5 PM") without our
// platform ever seeing the sale: no ticket rows, no QR codes, nothing in POS
// Presales. Until those sales are imported (see the brief), this is the door
// list for them.
//
// Every paid Payment Links order since START, one row per dated line item,
// sorted by show then surname. "Paid" means at least one tender that is not a
// FAILED or VOIDED card attempt (Square keeps declined attempts on the order,
// see #431). Returned quantities come off the count. Lines whose variation
// does not name a date (a beer, a film pass) are skipped.
//
// The buyer's name is not on the order. It comes from the payment's Square
// customer record, falling back to the billing name; email from the payment.
//
// Usage:
//   SQUARE_ACCESS_TOKEN=... node scripts/square-will-call.mjs ~/Documents/will-call.csv
// or, with the token in the macOS Keychain (item kenworthy-square-prod):
//   node scripts/square-will-call.mjs ~/Documents/will-call.csv
// Optional: START=2026-09-01 (default)
//
// The CSV holds patrons' names, emails and phone numbers. Write it outside the
// repo. Makes no writes to Square; the only POST is order search, a read.

import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const OUT = process.argv[2];
if (!OUT) {
  console.error('Usage: node scripts/square-will-call.mjs <output.csv>');
  process.exit(1);
}
let TOKEN = process.env.SQUARE_ACCESS_TOKEN;
if (!TOKEN) {
  try {
    TOKEN = execSync('security find-generic-password -s kenworthy-square-prod -w', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch { /* not on a Mac, or no Keychain item */ }
}
if (!TOKEN) {
  console.error('SQUARE_ACCESS_TOKEN is not set and no Keychain item kenworthy-square-prod. Nothing was called.');
  process.exit(1);
}
const START = `${process.env.START ?? '2026-09-01'}T00:00:00Z`;
const BASE = 'https://connect.squareup.com/v2';
const H = { Authorization: `Bearer ${TOKEN}`, 'Square-Version': '2025-01-23', 'Content-Type': 'application/json' };
const get = async (p) => (await fetch(BASE + p, { headers: H })).json();
const locs = await get('/locations');
let cursor, orders = [];
do {
  const r = await (await fetch(`${BASE}/orders/search`, { method: 'POST', headers: H, body: JSON.stringify({ cursor, limit: 500,
    location_ids: locs.locations.map((l) => l.id),
    query: { filter: { source_filter: { source_names: ['Payment Links'] }, date_time_filter: { created_at: { start_at: START } } } } }) })).json();
  if (r.errors) throw new Error(JSON.stringify(r.errors));
  orders.push(...(r.orders ?? [])); cursor = r.cursor;
} while (cursor);

const rows = []; const skipped = {}; const statuses = {};
for (const o of orders) {
  const tenders = (o.tenders ?? []).filter((t) => !['FAILED', 'VOIDED'].includes(t.card_details?.status));
  if (!tenders.length) { skipped.unpaid = (skipped.unpaid ?? 0) + 1; continue; }
  for (const t of tenders) statuses[t.card_details?.status ?? t.type] = (statuses[t.card_details?.status ?? t.type] ?? 0) + 1;
  const pay = (await get(`/payments/${tenders[0].payment_id}`)).payment ?? {};
  const cid = o.customer_id || pay.customer_id;
  const c = cid ? (await get(`/customers/${cid}`)).customer ?? {} : {};
  const first = c.given_name || pay.billing_address?.first_name || '';
  const last = c.family_name || pay.billing_address?.last_name || '';
  const email = pay.buyer_email_address || c.email_address || '';
  const phone = c.phone_number || '';
  // Returned quantities per line uid, so a refunded ticket comes off the list.
  const returned = {};
  for (const r of o.returns ?? []) for (const li of r.return_line_items ?? []) returned[li.source_line_item_uid] = (returned[li.source_line_item_uid] ?? 0) + Number(li.quantity);
  const refunded = (o.refunds ?? []).filter((r) => ['APPROVED', 'COMPLETED', 'PENDING'].includes(r.status)).reduce((s, r) => s + (r.amount_money?.amount ?? 0), 0);
  for (const li of o.line_items ?? []) {
    // Only dated admissions belong on a door list: the variation names the show ("December 12 at 5 PM").
    if (!/(January|February|March|April|May|June|July|August|September|October|November|December) \d/.test(li.variation_name ?? '')) { skipped.not_a_show = (skipped.not_a_show ?? 0) + 1; continue; }
    const qty = Number(li.quantity) - (returned[li.uid] ?? 0);
    rows.push({ event: li.name, show: li.variation_name ?? '', last, first, qty, email, phone,
      paid: ((o.total_money?.amount ?? 0) / 100).toFixed(2), refunded: (refunded / 100).toFixed(2),
      purchased: new Date(o.created_at).toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }), square_order: o.id });
  }
}
rows.sort((a, b) => a.event.localeCompare(b.event) || a.show.localeCompare(b.show) || a.last.localeCompare(b.last) || a.first.localeCompare(b.first));
const cols = ['event', 'show', 'last', 'first', 'qty', 'email', 'phone', 'paid', 'refunded', 'purchased', 'square_order'];
const esc = (v) => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
writeFileSync(OUT, [cols.join(','), ...rows.map((r) => cols.map((k) => esc(r[k])).join(','))].join('\n') + '\n');
const summary = {};
for (const r of rows) { const k = `${r.event} | ${r.show}`; summary[k] ??= { orders: 0, tickets: 0, refunded_orders: 0, no_name: 0 }; summary[k].orders++; summary[k].tickets += r.qty; if (r.refunded !== '0.00') summary[k].refunded_orders++; if (!r.first && !r.last) summary[k].no_name++; }
console.log({ payment_link_orders: orders.length, skipped, tender_statuses: statuses });
console.table(summary);
