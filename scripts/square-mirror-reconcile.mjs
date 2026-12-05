// READ-ONLY. Does the platform's copy of Square's sales agree with Square?
//
// Compares, month by month, gross sales and returns in square_sale_lines with
// Square's Reporting API (ItemTransactions, RECOGNIZED: the figures behind
// Square's own Dashboard reports). Every month should match to the cent except
// Dec 2023 (+$21) and Jan 2024 (-$21), one card captured after midnight that
// the copy cannot date (FINDINGS §2). Any other month that differs means an
// order is missing or the paid_at rule (_shared/square_mirror.ts paidAt) has
// met a case it does not know: compare that month per day, then per item.
// See docs/briefs/FINDINGS-square-sales-mirror.md.
//
//   SQUARE_ACCESS_TOKEN=... node scripts/square-mirror-reconcile.mjs <supabase workdir> 2022-03 2026-12
//
// The workdir is any checkout linked (supabase link) to the project to check.
// The token is the production Square access token; it is only sent to Square.

import { execFileSync } from 'node:child_process';

const [workdir, from, to] = process.argv.slice(2);
const token = process.env.SQUARE_ACCESS_TOKEN;
if (!workdir || !from || !to || !token) {
  console.error('usage: SQUARE_ACCESS_TOKEN=... node scripts/square-mirror-reconcile.mjs <workdir> <YYYY-MM> <YYYY-MM>');
  process.exit(1);
}

const months = [];
for (let [y, m] = from.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= to; m === 12 ? (y++, (m = 1)) : m++) {
  months.push(`${y}-${String(m).padStart(2, '0')}`);
}

async function load(query) {
  for (let i = 0; i < 60; i++) {
    const res = await fetch('https://connect.squareup.com/reporting/v1/load', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    const p = await res.json();
    if (p.error === 'Continue wait') { await new Promise((r) => setTimeout(r, 1000)); continue; }
    if (!res.ok || p.error) throw new Error(`Reporting API: ${p.error ?? res.status}`);
    return p.data ?? [];
  }
  throw new Error('Reporting API did not finish');
}

const last = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const square = await load({
  measures: ['ItemTransactions.sales_gross_amount', 'ItemTransactions.returns_gross_amount'],
  timeDimensions: [{ dimension: 'ItemTransactions.local_reporting_timestamp', dateRange: [`${from}-01`, `${to}-${last(to)}`], granularity: 'month' }],
  filters: [{ member: 'ItemTransactions.revenue_recognition_state', operator: 'equals', values: ['RECOGNIZED'] }],
});
const sq = new Map(square.map((r) => [
  String(r['ItemTransactions.local_reporting_timestamp.month']).slice(0, 7),
  { gross: Math.round(Number(r['ItemTransactions.sales_gross_amount']) * 100), returns: Math.round(Math.abs(Number(r['ItemTransactions.returns_gross_amount'])) * 100) },
]));

// Returns are dated by the return order's own creation, as Square dates them.
const sql = `select to_char(d, 'YYYY-MM') m, sum(g) gross, sum(r) returns from (
  select sale_date d, gross_sales_cents g, 0 r from public.square_sale_lines where kind = 'sale'
  union all
  select (o.created_at at time zone 'America/Los_Angeles')::date, 0, l.gross_sales_cents
    from public.square_order_lines l join public.square_orders o on o.id = l.order_id
   where l.kind = 'return' and o.state = 'COMPLETED'
) x where d >= '${from}-01' and d < ('${to}-01'::date + interval '1 month') group by 1 order by 1`;
const out = execFileSync('supabase', ['db', 'query', '--linked', '--workdir', workdir, sql], { encoding: 'utf8' });
const rows = JSON.parse(out.slice(out.indexOf('{'))).rows;
const ours = new Map(rows.map((r) => [r.m, { gross: Number(r.gross), returns: Number(r.returns) }]));

let bad = 0;
const usd = (c) => (c / 100).toFixed(2).padStart(11);
console.log('month        ours gross   Square gross   ours returns   Square returns');
for (const m of months) {
  const o = ours.get(m) ?? { gross: 0, returns: 0 };
  const s = sq.get(m) ?? { gross: 0, returns: 0 };
  const ok = o.gross === s.gross && o.returns === s.returns;
  if (!ok) bad++;
  console.log(`${m}  ${usd(o.gross)}  ${usd(s.gross)}   ${usd(o.returns)}   ${usd(s.returns)}  ${ok ? 'ok' : 'DIFFERS'}`);
}
console.log(bad ? `${bad} month(s) differ` : 'every month matches');
process.exit(bad ? 2 : 0);
