---
brief: square-sales-import
title: Tickets sold in Square (register, Square Online, payment links) count toward sold, tier limits and capacity
status: shipped
track: data
severity: P1
date: 2026-12-04
shipped_in: ["#453"]
shipped_at: 2026-12-04
verified: true
---

# Square sales import

## Why this exists

On 4 Dec 2026 staff sent a Square report showing **65** Preferred Seating sold
for the Grand Kyiv Ballet *Nutcracker*, 20 Dec 1 PM. Our listing said **52**,
and the tier's limit was **56**, so the website was still offering 4 more seats
that did not exist.

A read-only check of every Square order since 1 Aug 2026 that sells one of our
mapped showing variations (`showing_square_variations`) found:

| Where it sold | Square `source.name` | In `tickets`? |
|---|---|---|
| This website and our own box-office screens | `Kenworthy Website` | yes |
| Dashboard payment links | `Payment Links` | yes, since #433 (rentals only) |
| **Square register app at the box office** | *(none)* or `Point of Sale` | **no** |
| **Square Online** (older storefront) | `Square Online` | **no** |

- The box office sells tickets on **Square's own register app**, not on
  `/admin/pos`. Since 1 Nov 2026 there were **506 register orders** on our
  showings' variations and **none** were in `tickets` (checked by payment id and
  `reference_id`). Since August no ticket in our database has had a `card` or
  `cash` payment method at all.
- So every "sold / capacity" count, every tier limit, and the capacity trigger
  have only ever counted website sales. A show could sell out at the door and
  still sell online.
- The Nutcracker gap was **Square Online** (10 Preferred + 3 GA at 1 PM, 4
  Preferred at 7 PM, sold 5 Aug – 13 Oct) plus **3 Preferred on the register**
  on 29 Oct. Square Online's last order of any kind was 13 Oct; whether the
  storefront still lists tickets has not been checked.

## Decisions (Tom, 4 Dec 2026)

- Import **all** Square-side sales: register, Square Online and payment links.
- Register sales go on the ticket-holder list, labelled **"Square register"**,
  but **not** in POS Presales: they are walk-ups who bought at the counter, not
  presales still to arrive.
- **Backfill to 1 Aug 2026.** Past shows' sold counts become the real totals,
  so attendance history and analytics will rise.
- **Not now:** writing sold-out state or stock counts back to Square (see
  "Future option" below).

## What was built

**Edge function `square-link-sync`** (name kept, so the existing callers work):

- **Scheduled:** pg_cron runs it every 5 minutes (`square-sales-sync`, minute
  2/7/12…). It reads every Square order *updated* since its watermark
  (`square_sales_sync_state.since`, starting at 1 Aug 2026), oldest first, in
  time-boxed batches (60 s plus one page), so the backfill catches up over the
  first few runs.
- **Staff:** the ticket-holder list and POS Presales still call it with
  `showing_ids`. That runs the same incremental read (15 s budget) plus the old
  180-day payment-link read for those showings. The second read catches a
  rental whose existing Square item was linked after it sold.
- Our own orders are skipped by source name, and also by payment id: an order
  whose payment is already on one of our tickets is never imported.
- Each person gets a stable `square_import_ref` (`sq:<order>:<line uid>:<n>`),
  so runs are idempotent. `payment_method` records where the sale happened
  (`square_pos`, `square_online`, `square_link`), and the tier comes from the
  mapping's tier name.
- **Refunds:**
  - Cancelled orders, and refunds on the order itself, take tickets off as
    before.
  - Square records a register refund as a **separate return order** that names
    the original order and line; the original order is unchanged. That pattern
    appears in 13 return orders on ticket lines since August.
  - Return lines are stored in `square_ticket_returns`, and the last *n* tickets
    of the line are marked refunded. This happens whichever of the sale and the
    return is read first.
- Buyers:
  - Payment links and Square Online: name and email come from the payment and
    the Square customer. Square Online orders carry no recipient on the order.
  - Register sales: no lookup unless the cashier attached a customer, so
    walk-ups stay nameless.

**Migration `20261204224042_square_sales_import.sql`:**

- `enforce_ticket_pricing` keeps Square's price for all three methods.
- `enforce_showing_capacity` and `enforce_showing_not_past` let an imported
  row through. It records a sale that already happened, so a limit or a past
  date can't un-sell it. Refusing it would hide a paid buyer and under-count
  every limit after it. Only the service role inserts tickets, and pricing
  insists these rows name their Square payment and line.
- New tables: `square_ticket_returns` and `square_sales_sync_state` (staff can
  read both).
- The cron job. It reuses the catalog guard's configured URL (with the name
  swapped) and the Vault service key.
- `host_ticket_types` names the new methods.

**Website:**

- Labels "Square register" and "Square Online" on the ticket-holder list.
- POS Presales skips `square_pos`.
- "Undelivered orders" now ignores imported rows. Before this fix, 42
  payment-link orders sat there permanently, because they get Square's receipt,
  never ours.

## What will change for staff

- **Sold counts rise on every show that sold at the door**, past and future.
  This includes Listings rows, Analytics attendance and Box Office Receipts.
  Receipts per showing now include door money taken in Square.
- Tier limits and capacity now hold across every channel. **Note:** the
  website only learns of a register sale at the next 5-minute run.
- The ticket-holder list gains many nameless "Square register" rows.

## Future option, not built: tell Square when a tier is full

If a show oversells again *because the register kept selling* after the website
closed a tier, consider writing state back to Square:

- **Option A:** turn on Square inventory tracking for each showing's variations,
  and push our "remaining" number as the stock count.
- **Option B:** mark the variation sold out at the location when a tier or show
  closes.
- **Unverified:** whether the Square register app *blocks* a sale of an
  out-of-stock or sold-out item, or only warns. Check that in the Square sandbox
  before building.
- **Risk:** this would be our first write to Square's catalog or inventory from
  an automatic process. Square catalog writes replace rather than merge (the
  14 Aug 2026 incident), so touch only inventory counts or the sold-out flag,
  never the item. Read-modify-write only.

## Verification so far

- Deno tests on the real production shapes:
  - a register sale, a Square Online cart left as DRAFT, a cancelled order, a
    return order;
  - "last n off, only once" on returns.
- Staging (with a transaction rolled back afterwards):
  - an import is accepted on a past showing and on a full house, at Square's
    price;
  - a cash row in the same places is still refused;
  - an import without its Square ref is refused.
- Staging: the scheduled call returned 200, read 100 sandbox orders and advanced
  its watermark. Sandbox has no Square-side ticket sales, so the insert path was
  not exercised there.
- Run over the real Nutcracker orders, the logic adds exactly 10 + 3 Preferred
  at 1 PM (65 total, matching Square's report), 4 Preferred at 7 PM, and 3 GA at
  1 PM.

## Follow-up: invoices are not the register (5 Dec 2026)

As first shipped, every order that was not a payment link or Square Online was
labelled `square_pos`, "Square register". So a ticket billed on a Square
invoice (a rental's or event's invoice) would have read as a walk-up at the
counter, and been left off Today's presales. Tom flagged it.

- **Effect so far: none.** On 5 Dec 2026 production had 0 imported tickets from
  invoice orders. The 112 invoices since August carry rental, staff, licensing,
  concession and fundraiser lines, none on a mapped variation.
- **Fix:** `methodForSource` names every source. No source or "Point of Sale" is
  the register; "Invoices" is `square_invoice` ("Square invoice"); the pre-2025
  names "Checkout Link" and "Square Online Store" map with their successors; and
  any source not named is `square_other` ("Square (other)"), never the register.
  Migration `20261206050351` lets the two new methods through the same three
  triggers and names them in `host_ticket_types`.
- An invoice imports once it is paid (COMPLETED with a tender, as a real paid
  invoice is: keyed card, a customer, no fulfillment). An open, unpaid invoice
  admits nobody yet.
- **Not settled:** 63 "Fall Fundraiser Ticket(s)" were sold on 20 invoices
  ($9,450) as typed-in items, not linked to a showing, so no listing counts them.
  Tom doesn't know whether the fundraiser was a listing here; ask staff.
