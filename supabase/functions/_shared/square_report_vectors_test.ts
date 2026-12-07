import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  bucketFor,
  CONCESSION_CATEGORIES,
  PASS_CATEGORIES,
  RENTAL_CATEGORIES,
  reportCategory,
  TICKET_CATEGORIES,
} from './square-reporting.ts';

/**
 * The report rules exist twice: here (the Overview and the QBO export, on
 * Square's Reporting API) and in SQL (square_report_category /
 * square_report_bucket, for reports on the Square copy). One set of cases,
 * supabase/tests/report_bucket/check.sql, holds both: this test runs the TS
 * rules on it, and that file runs the SQL rules on it against a database.
 */
const sql = Deno.readTextFileSync(new URL('../../tests/report_bucket/check.sql', import.meta.url));

const lit = (s: string) => (s === 'NULL' ? null : s.slice(1, -1).replaceAll("''", "'"));
const TUPLE = /^\s*\(('(?:[^']|'')*'|NULL), ('(?:[^']|'')*'|NULL), ('(?:[^']|'')*'), ('(?:[^']|'')*')\),?\s*$/;
const cases = sql.split('\n').filter((l) => TUPLE.test(l)).map((l) => {
  const [, c, i, wc, wb] = l.match(TUPLE)!;
  return { category: lit(c), item: lit(i), wantCategory: lit(wc)!, wantBucket: lit(wb)! };
});

Deno.test('the shared cases were read', () => {
  assert(cases.length >= 30, `only ${cases.length} cases parsed from check.sql`);
});

Deno.test('the TS rules agree with every shared case', () => {
  for (const c of cases) {
    const got = reportCategory(c.category, c.item);
    assertEquals(got, c.wantCategory, `category for ${c.category} / ${c.item}`);
    // bucketFor treats Uncategorized as Other by not knowing it; same result.
    assertEquals(bucketFor(got), c.wantBucket, `bucket for ${got}`);
  }
});

Deno.test('every named category in the TS sets has a shared case', () => {
  // A name added to a set here without a case would never be checked in SQL.
  const covered = new Set(cases.map((c) => c.category));
  for (const set of [TICKET_CATEGORIES, CONCESSION_CATEGORIES, PASS_CATEGORIES, RENTAL_CATEGORIES]) {
    for (const name of set) assert(covered.has(name), `no case in check.sql for "${name}"`);
  }
});
