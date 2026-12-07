---
brief: fall-fundraiser-category
title: Typed-in Fall Fundraiser sales are reported as one "Fall Fundraiser" category, not as tickets
status: shipped
track: data
severity: P2
date: 2026-12-07
shipped_in: ["#461"]
shipped_at: 2026-12-07
verified: true
---

# Fall Fundraiser category

## Why

The Fall Fundraiser is sold on Square invoices as typed-in lines, never as a
listing: "Fall Fundraiser Ticket", "Fall Fundraiser Tickets", "… - 1 Table",
"… - 1/2 Table", "… - 1/4 Table", "… - 3 tickets". Square files them under
**Uncategorized**. The QBO Export therefore showed each spelling as its own
unmapped item, and a new spelling next year would arrive unmapped again.

Tom, 7 Dec 2026: since they were typed-in items, they were not a listing. Report
them as **Fall Fundraiser**, part of the books but not as a show or movie
ticket. Don't guess what each line was (a seat, a table, an auction item, an
in-person gift).

## What the data held (read-only, production, 7 Dec 2026)

From the Square copy (`square_sale_lines`):

- 2026: 17 paid lines, 52 units, **$7,800**, all on Invoices, Aug–Oct. A
  further 2 cancelled invoices (10 units, $1,500) and 1 still open (1, $150) are
  not sales. Those 63 units / $9,450 were the figure first quoted.
- 2025: 14 paid lines (tables and tickets), June–Nov, also typed-in invoices.
- 2024: "Fall Fundraiser: ULTIMATE MOVIE TRIVIA" was a real catalog item in
  "6 Live Event Tickets", sold as a show. It **stays a ticket**: the rule below
  only touches Uncategorized items.
- None of these lines is in `tickets`: the sales import only imports lines on
  variations mapped to a showing.

## Change

- `typedInCategory(itemName)` in `_shared/square-reporting.ts`: an Uncategorized
  item whose name starts "Fall Fundrais…" (any case) reports as
  `Fall Fundraiser`. The one place the rule lives.
- **QBO Export** (`buildJournal`): those items join one source, kind `category`,
  key `Fall Fundraiser`, mapped by `square_category` / `Fall Fundraiser`. The
  export screen's existing account picker saves exactly that, so one choice
  books every spelling. It does not fall back to the Uncategorized mapping.
- **Overview** (`shape`): `uncategorizedQuery` now reads per item **and
  channel**, so the amount, count and channel split move out of Uncategorized
  into a "Fall Fundraiser" row in Revenue by Category, and out of the "What's in
  Uncategorized" list. Its bucket is Other (`bucketFor`), so Tickets Sold and
  Avg / Ticket are unchanged. If the item read hits its row limit, nothing
  moves (a partial move would be wrong in both rows).

## Verification

- Deno: journal groups two spellings into one mapped source and balances; the
  Uncategorized mapping does not capture it; Overview moves amount, quantity and
  channels, leaves tickets alone, merges an item seen on two channels; a cut-off
  read moves nothing. Full suite 815 passed.
- Live, read-only, Aug–Oct 2026 against production Square with the branch code:
  Overview "Fall Fundraiser" $7,800.00 / 52, all Invoices; journal source the
  same; no fundraiser-named item left in Uncategorized; Square accepted the
  item × channel query (53 rows). Matches the Square copy to the cent.

## Not done

- No account is chosen. The accountant picks one for "Fall Fundraiser" on the
  export screen (it shows as UNMAPPED until then).
- Reports on the Square copy use the same rule through `square_report_category`
  (BRIEF-square-sales-report); `square_sale_lines` itself still has no category for them.
- Square itself is unchanged. A "Fall Fundraiser" item or category in Square's
  catalog would make future invoices arrive categorised; that is a Square write
  and a staff decision.

## Shipped (7 Dec 2026)

`square-analytics` deployed to production (rollback v22). No migration, no web
change. The accountant still has to choose an account for "Fall Fundraiser" on
the QBO Export screen.
