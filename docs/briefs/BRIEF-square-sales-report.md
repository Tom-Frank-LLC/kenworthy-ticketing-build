---
brief: square-sales-report
title: The concession stand and every other Square category are reported from the Square copy, for any period back to 2022
status: built
track: data
severity: P1
date: 2026-12-07
verified: false
---

# Sales by category from the Square copy (piece 4)

Piece 4 of BRIEF-square-sales-mirror. Tom, 7 Dec 2026: "go ahead on the
remaining square pieces".

## Why

The stand rings up on Square's own register, so `concession_sales` has had no
rows since August and every screen that read it showed the stand as $0:

- **Box Office → Today**: Concessions $0.00 every day.
- **Analytics → Labor vs Sales**: revenue $0. It read `concession_sales`, and
  `tickets.created_at`, a column `tickets` does not have, so that read failed
  and returned nothing too. It also dated shifts by UTC, so every shift starting
  after 4 PM Pacific landed on the next day.

## What the data held (read-only, production, 7 Dec 2026)

The copy's per-category gross and returns against Square's Reporting API
(ItemTransactions, RECOGNIZED), for Jul 2023, Dec 2024, Oct 2026 and Nov 2026:

- **Monthly totals agree to the cent** in all four months, gross and returns.
- **The split by category differs**, because Square files a sale under the
  category the item had *when it was sold*, and the copy knows only each item's
  category *today*. Nov 2026: every bucket exact. Oct 2026: the stand is $70.00
  higher in the copy (an item later moved into "Concessions"). Jul 2023 and Dec
  2024 differ widely: staff have since reorganised categories (2023 had "6 Film
  Ticket Sale"; theatre rentals were uncategorised).
- **Day by day, 4–6 Dec 2026**: the stand's gross and discounts match Square
  exactly (Sat 5 Dec: $1,835.50 gross, $2.25 discounts).

Today's categories were chosen on purpose: one taxonomy across all years is
what a year-on-year stand report needs. The report says so on screen.

## Change

- Migration `20261207180130_square_sales_report`:
  - `square_report_category(category, item)` and `square_report_bucket(category)`:
    the SQL copy of `typedInCategory` / `bucketFor` (Fall Fundraiser rule
    included). One set of cases, `supabase/tests/report_bucket/check.sql`, holds
    both: `square_report_vectors_test.ts` runs the TS rules on it (and fails if
    a named category in the TS sets has no case), and the SQL file runs the SQL
    rules on it against a linked database (0 rows = agree). New TS helper
    `reportCategory`.
  - View `square_report_lines` (security_invoker): copy lines with report
    category, bucket, net (gross − discounts).
  - Admin-only RPCs, aggregated in SQL: `square_sales_by_category(from, to)`,
    `square_sales_by_item(from, to, category)` (≤500 rows, said on screen),
    `square_sales_by_day(from, to)` (≤900 days, refused beyond, so PostgREST's
    1000-row cap cannot cut it silently). Net = before tax, after discounts,
    less refunds.
- **Box Office → Today**: a fourth card, "Concession stand today — Square". The
  counter card is unchanged: the stand is Square's register, not this counter,
  and folding it in would make that card mean two things again.
- **Analytics → Sales by Category** (new section, its own period: today, this
  month, last month, each year to 2022, or chosen dates): stand first, then
  tickets, passes, rentals, other; a category opens to its items.
- **Labor vs Sales** (`square-labor`): revenue per venue day from
  `square_sales_by_day` (tickets + stand), and shifts dated by venue day.
- CI `deno test` gains `--allow-read` (the vectors test reads check.sql);
  CLAUDE.md lists the new SQL check.

## Verification

- Staging: migration applied; `check.sql` 0 rows; access test (rolled back):
  anon refused (no EXECUTE), signed-in without role refused ("Sales reports are
  for admins"), admin aal2 answered all three, a 2022–2026 day range refused;
  anon surface 0 rows. `square-labor` deployed; web `3338d464` (rollback
  `c0878c23`).
- Deno 832 passed; vitest 1467 passed; tsc clean.
- **Not exercised:** the screens in a browser as a signed-in admin (staging's
  copy holds sandbox orders only, so the real figures are the production
  comparison above), and Labor vs Sales against real Square Labor shifts.

## Not done

- Historical category (as Square reports it) would need each line's
  `catalog_version` and the catalog as of that version; the copy stores
  neither. Totals are unaffected.
- The Overview stays on the Reporting API.

## Release

1. `supabase db push` (migration `20261207180130`).
2. Deploy `square-labor`.
3. Web deploy (Box Office Today card, Sales by Category section).

## "6 Redeem" is not tickets (7 Dec 2026)

The "6 is tickets" fallback counted Square's "6 Redeem" category ($0 pass and
free-film admissions at the door) as tickets sold: 158 of October 2026's 1,816
Tickets Sold on the Overview and 360 of November's 2,562, which also pulled
Avg / Ticket down. Tom: fix it. `bucketFor` and `square_report_bucket` now put
any category matching "redeem" in Other ($0, so no money moves) ahead of the
fallback; the shared vectors pin both. Those people are counted as door
admissions instead (BRIEF-square-door-admissions). Release adds a
`square-analytics` deploy, which carries the Overview's copy of the rule.
