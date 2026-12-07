---
brief: square-sales-mirror
title: The platform keeps its own copy of every Square sale since 2022, and pass sales, door admissions, concessions and history read from it
status: in-progress
track: data
severity: P1
date: 2026-12-04
verified: false
findings: FINDINGS-square-sales-mirror.md
---

# Square sales copy

## Why this exists

The tickets work (BRIEF-square-sales-import, #453) found that most of the
theatre's sales happen on Square's own register app, which this platform
never sees. An audit of every Square order since 1 Aug 2026 then found four
more gaps (see FINDINGS-square-sales-mirror.md §1):

1. About 208 film passes sold in Square, none in `film_pass_orders`.
2. About 1,470 pass and free-film admissions rung at the door as $0 lines,
   none counted as attendance.
3. About 1,450 ticket lines for Aug–early Sep shows on Square items never
   linked to a listing.
4. Concessions exist only in Square; Box Office → Today shows $0.

Tom (4 Dec 2026) agreed to fix 1 and 2, wants 4 read from Square including
history, cares about 3, and "ideally we would be able to track all the
historical data from Square, so that the reporting/accounting section can
become more useful."

So instead of a separate importer per gap, the platform keeps one copy of
everything Square holds, and each gap becomes a reading of that copy.

## The pieces, each its own release

1. **The copy** (this PR). `square_orders`, `square_order_lines`,
   `square_order_tenders`, `square_catalog`; view `square_sale_lines`;
   edge function `square-mirror` on a 5-minute schedule, backfilling to
   Square's first order (28 Mar 2022). Admin-only to read.
   Acceptance: `scripts/square-mirror-reconcile.mjs` matches Square's
   Reporting API to the cent for every month.
2. **Pass sales** (shipped 7 Dec 2026, #457). Read from the copy, not copied into
   `film_pass_orders`: the platform's pass tables had no activated pass and no
   admission, and a register sale is a card over the counter, not a platform
   pass with a balance (FINDINGS §4). `square_pass_catalog` names the pass
   items (a category and six items), `square_pass_sale_lines` and
   `square_pass_sales(from, to)` read them, and Admin → Film Passes → Pass
   sales shows sold by channel (register, Square Online, website, payment
   link), refunded and net sales for any year back to 2022.
3. **Door admissions** (built 7 Dec 2026, BRIEF-square-door-admissions). Each `… Redeemed` line becomes an admission on the
   showing playing when it was rung: within 2 h before to 1 h after a start,
   which places 93% (single screen, never two candidates). The rest go on a
   "needs a show" list for staff to assign. Measured in FINDINGS §3.
4. **Concessions and reports** (built 7 Dec 2026, BRIEF-square-sales-report) read the copy, for any date range back to 2022:
   Box Office → Today, and the reporting section.
5. **Aug–Sep history** (built 7 Dec 2026). Link the unlinked Square items to
   their showings so those sales count (the ticket import then picks them up).
   Migration `20261207180407` maps the 20 variations whose names carry an exact
   date and time (988 tickets, $10,493.00, 18 showings) and sets the import's
   read back to 1 July so it reads those orders again; imports are idempotent.
   Five more variations needed a person; Tom decided them on 7 Dec 2026, and
   migration `20261207180943` creates the missing Hadestown 22 Aug 12:30 PM
   showing and links all five (+87 net). Together: 25 variations, 1,075
   tickets, $11,192.00, 20 showings. FINDINGS §5 and
   `docs/data/square-aug-sep-linking.csv`. No Square write.

## Out of scope

Writing anything to Square. Square stays the record; the copy is read-only to
everyone but the service role.

## Costs

About 130k orders since 2022 (≈30k a year). Expected size well under 200 MB;
the production database was 88 MB before this.
