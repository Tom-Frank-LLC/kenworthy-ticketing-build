---
brief: rental-will-call
title: Rental tickets sold by Square payment link reach the door, and a signed rental creates its own unlisted listing
status: shipped
shipped_in: ["#433", "#434", "#435", "#436", "#PRNUM"]
shipped_at: 2026-11-30
track: feature
severity: P1
date: 2026-11-30
verified: true
---

# Rental will-call

## Why this exists

On 30 Nov 2026 the Transactions tab showed several paid **"MBC presents The
Nutcracker"** orders marked **OPEN**. They were sold through **Square payment
links** made in the Square dashboard, not through our platform. Read-only checks
against production Square found:

- **42 paid orders for 157 tickets, $1,664.20**, for 12 Dec at 2 PM (78
  tickets) and 5 PM (79 tickets). Sales started 21 Nov and were still coming in.
  MBC is almost certainly the Moscow Ballet Club: a "Moscow Ballet Club Recital"
  link sold from the same Square item on 19 Nov before it was renamed.
- Every order is **OPEN** with a **DIGITAL fulfillment in `PROPOSED`**. Square
  never completes a digital fulfillment by itself. The money is all collected
  (`CAPTURED` card or Cash App tenders, `net_amount_due` 0).
- **Our platform holds none of these sales.** There are no `tickets` rows and no
  QR codes, and nothing appears in POS Presales, which reads only our own ticket
  rows (`src/components/pos/TodaysPresales.tsx`). There is no listing for the
  show on our platform either. On the night, Presales would show the show as
  empty.
- This has happened before at smaller scale. From Nov 2025 to Aug 2026, 28 paid
  **film-pass** orders went through payment links and all are still OPEN. Passes
  were handed over at the counter, so no event ever depended on a door list.

For 12 Dec specifically, `scripts/square-will-call.mjs` produces the door list
(see "Stopgap" below).

## Decisions (Tom, 2026-11-30)

- **Every rental gets a listing, ticketed or not, created when its contract is
  signed.** It is unlisted: kept off the public site and calendar.
- **The door list is POS Presales** and the ticket-holder list behind it. No new
  door screen. Admin also gets a printable, exportable version.
- **The Transactions badge reads "Rental will-call".**
- Whether MBC has a rental record on file: Tom is asking.

## Progress

- **Part 2 (payment-link sales become door tickets) is built** in this PR:
  migration `20261130213405_square_link_tickets.sql`, the `square-link-sync`
  function, `_shared/square_link.ts`, the Presales and ticket-holder-list sync,
  and a **Print list** will-call sheet (`WillCallSheet`). Run read-only over
  production's real orders, the import logic reproduced the stopgap CSV
  exactly: 24 orders / 78 tickets at 2 PM, 18 / 79 at 5 PM, $1,664.20.
- **"Unlisted" was measured, not assumed.** An **Inactive** event with
  **active** showings already behaves as unlisted:
  - the public feed drops any showing whose production is not active
    (`embeddedProduction`, `src/hooks/useFeed.ts`);
  - anon RLS on `events` hides the event itself;
  - POS and Presales select by `showings.is_active`, and staff can read
    inactive events.

  So part 1 needs no new flag. Not yet checked: `/showing/:id` opened directly
  for such a showing, and the Worker sitemap.
- **Part 1 (a signed rental creates its listing) is built** in #434:
  `create_unlisted_listing()` (the listing), `create_rental_listing(rental)`
  (what a rental record says it is) and a BEFORE UPDATE trigger on
  `contract_status` → `signed` that writes `linked_event_id` in the same row
  update. A listing that fails never blocks the signature. Hand-made
  listings (MBC, no rental record) use the same `create_unlisted_listing()`.
  - **Showings come from the request's showtimes, not the Term.** The Term
    runs from staff prep to clean-up; the audience comes at the showtimes.
    This overrides "taken from the contract's Term" below.
  - A run gets one showing a day (capped at two weeks); no usable time gets
    the event with no showings; marquee bookings get nothing; a non-ticketed
    rental gets `info_only` with walk-in showings.
  - A ticketed rental's showings start at **$0**: the request has no price.
    Staff set it, or the rental sells through Square and the price never
    matters to us.
- **Two safety fixes found while mapping the Nutcracker (#434):**
  - `square-showing-variations` matched variations by name only. A
    dashboard-made name ("December 12 at 2 PM") never matches ours
    ("Saturday, December 12 at 2 PM"), so the next ShowingForm save would
    have appended a duplicate in Square and moved the mapping onto it. A
    mapping we hold now wins over the name.
  - `square-link-sync` marked any imported row "refunded" once its order
    dropped out of the read, which an order older than the 180-day window
    does, and every order does if the mapping moves. Now only rows whose
    order was read, on a line still mapped, can be taken off.
- **Tom, 2026-11-30 (second round), built in the follow-up PR:**
  - **Several showtimes per request, including the same day.**
    `rental_requests.showtimes` (`[{date, time}]`), on the public form as rows
    of date + start time. The first and last fill `proposed_date`,
    `event_start_time` and `end_date` for everything that still reads them.
    The listing gets one showing per showtime (`rental_showtimes()`).
  - **"Mark signed (offline)"** for paper contracts: on the request and on
    the contract page. Runs `mark_contract_signed_offline()` (admin only,
    refuses an already-signed contract or a future date, records
    `signed_offline`), which fires the same trigger as e-signing.
  - **The Term stays as staff set it, with a clean default.** It now
    defaults to the showtime days, from the renter's arrival to their
    departure, and is never the show's start time. With no arrival or
    departure, it prints a ruled line for staff to fill in.
  - **The listing price.** The request asks for a ticket price when Kenworthy
    sells the tickets, and the listing starts at it. Matching a Square variation sets the
    showing to Square's price. A $0 ticketed showing is flagged on the panel.
  - **Square linking on the rental.** The request's "Showtimes, contract &
    listing" panel can create the listing, find and link the Square item
    (`find_items`, `link_item`), and match each showing to a variation by
    hand (`item_variations`, `map_variation`). The match is suggested from
    whatever date and time the variation's name contains. "Add unmatched
    showtimes to Square" uses the existing `ensure_showing` path.
- **Done 2026-11-30:** MBC's Nutcracker listing was made with
  `create_unlisted_listing()` and mapped to its two dashboard variations.
- **Correction, 2026-11-30: a rental the renter sells is EXTERNAL.** The
  first listings made every ticketed rental `ticket_type = 'ticketed'`. That
  left MBC's Nutcracker, which MBC sells through its own Square payment links,
  buyable by anyone holding its `/showing/:id` link. That was the wrong
  mode, not a missing block. An externally ticketed event has refused every
  sale since #329 (`price_ticket_order`: "Tickets for this showing are not
  sold here."). Now:
  - **Kenworthy sells it** (`needs_digital_ticketing`): `ticketed`, at the
    requested ticket price.
  - **The renter sells it:** `info_only`, ticketed entry, sold nowhere here.
  - **Not ticketed:** `info_only`, walk-in.

  The Nutcracker was switched to `info_only` in production and refuses
  online and counter sales. Payment-link buyers still import: the sync,
  Presales and the `square_link` pricing branch ignore `ticket_type`.
  Lesson: check a direct `/showing/:id` link for any new listing state, as
  the Progress note above said and nobody did.
- **Import done, 2026-11-30.** Staff opened the Nutcracker ticket-holder list and the
  sync imported 78 (2 PM) + 79 (5 PM) `square_link` tickets, all confirmed. Staff could
  not find that list at first: it sat behind a bare "0 / 530" pill. The Live Events row
  now reads "Ticket holders · N / capacity", and the rental panel has a **Ticket
  holders** button (#PRNUM).
- **Part 3 shipped (#PRNUM).** The Transactions tab shows a paid payment-link order as
  **"Rental will-call"** or **"Will-call"** in place of OPEN (the CSV gains a Will-call
  column; the drawer keeps Square's state beside it). Tom chose "Will-call" for film
  passes, which tells digital passes from paper ones. Rental means the order's variation
  is mapped to a showing Kenworthy does not sell itself (info only / RSVP) or one linked
  to a rental request. Not the rental link alone: production has **no MBC rental
  request** (checked 2026-11-30), and the Nutcracker is the case the label exists for.
- **Cash App / Afterpay fix (#PRNUM).** `tenderCollected()` now takes the order. A
  statusless tender counts only when the order no longer owes its whole total. Checked
  against all 56,703 production orders since June 2025: it removes exactly the 8 failed
  WALLET / BUY_NOW_PAY_LATER attempts (all CANCELED, full total due) and changes no
  other tender. Those 8 had been listed in Transactions as sales.

## What already exists

| Piece | Where | State |
|---|---|---|
| Showing ↔ Square variation map | `showing_square_variations` (`showing_id`, `square_variation_id`, `square_item_id`) | Live. Written when a listing is created in Square through our platform. |
| Rental ↔ listing link | `rental_requests.linked_event_id` → `events.id` | **Column exists; nothing in `src/` or `supabase/functions/` writes it.** |
| Rental "executed" | `rental_requests.contract_status = 'signed'`, `signed_at` | Live (signing flow, #372 onward). |
| Rental flags | `rental_requests.is_public`, `is_ticketed`, `needs_digital_ticketing` | Collected on the request form; only displayed. |
| Door roster + CSV | `AttendeeSheet` (opened from Presales "Ticket holders") | Live, but our `tickets` rows only. |
| Listing visibility | `events.is_active`, `showings.is_active` | The only switch. **There is no "unlisted" state.** Tom remembered one existing; none was found in schema, types or `src/`. |
| Payment-link line items | Square orders, source `Payment Links` | Carry `catalog_object_id` = the variation, so they map exactly to a showing whenever the variation is in `showing_square_variations`. Name and email are **not** on the order: they come from the payment's `customer_id` → Square customer record (40 of 40 paid orders had a name), with the payment's `billing_address` and `buyer_email_address` as fallbacks. |

## The work

### 1. A signed rental creates its own listing

When a rental's contract becomes `signed`, create the listing automatically if
the rental doesn't have one yet:

- an **event** titled from `event_title`, with its showings taken from the
  contract's Term (dates and times, including the overrides in `contract_data`,
  #379/#380);
- `rental_requests.linked_event_id` set to the new event;
- **unlisted**: not on the public site, the calendar, the sitemap or the feed,
  but sellable at the POS, visible in Presales and scannable at the door.

**Prerequisite (largely answered, see Progress): an unlisted state.** Visibility today is `is_active`, so the
build must first establish what an inactive event's showings actually do in
each place: POS sell list, Presales (`TodaysPresales` filters
`showings.is_active` only), scanner, public feed, Worker SEO and sitemap. Only
then decide between:

- (a) reusing `events.is_active = false` with active showings, if that already
  gives exactly "unlisted", or
- (b) a real `events.listed boolean default true` that the public surfaces
  filter on.

Decide from measurement, not from this paragraph.

Optionally create the Square item at the same time using the existing "Create
in Square" path (#349/#393). Payment links made from that item then map back to
the showing with no further work. If the venue keeps making payment links by
hand from an item it created in Square itself, part 2 still needs a way for
staff to attach that item to the showing.

### 2. Payment-link sales become door tickets

Import each paid payment-link line item whose variation maps to a showing as
`tickets` rows. That puts them in Presales, `AttendeeSheet` (with its existing
CSV export) and the scanner for free:

- `status = 'confirmed'`, a distinct `payment_method` (e.g. `square_link`),
  `square_payment_id`, and buyer name and email from the Square customer;
- idempotent on Square order id + line `uid`, so re-running never duplicates.
  A refund or return in Square must take the rows back out (or mark them
  refunded);
- **capacity:** the capacity trigger can refuse an import if payment-link sales
  plus our own sales exceed `total_seats`. A refused import must be reported,
  never dropped silently, because those are people who have already paid;
- **pricing:** `enforce_ticket_pricing` checks row prices against our rules.
  Square's link price may not match a tier. Decide whether imported rows carry
  Square's actual price or are exempt, and test that against the trigger;
- when it runs: on opening Presales and the attendee sheet, plus a "Refresh
  from Square" button. Webhooks are optional, not required;
- items with **no** mapped showing are listed in an admin **Will-call** view,
  grouped by Square item and variation, printable and CSV-exportable, so
  nothing sold is invisible while the mapping is missing.

### 3. Transactions badge

A paid Payment Links order shows **"Rental will-call"** instead of OPEN (Tom,
2026-11-30). Only rentals can honestly carry that label, which is exactly what
the variation → showing → `rental_requests.linked_event_id` chain from parts 1
and 2 tells us. Still to decide: what the old payment-link **film-pass** orders
show, since they aren't rentals. Options are plain "Will-call", or no badge.

Also close a gap found while building the stopgap. `tenderCollected()` (#431)
reads only `card_details.status`, but a **WALLET** tender (Cash App) carries no
status on the order at all. A failed wallet attempt would therefore still count
as paid. Check it against the payment's `wallet_details.status`, or confirm
from real data that failed wallet attempts never appear as tenders.

## Stopgap until this ships

```bash
node scripts/square-will-call.mjs ~/Documents/"Kenworthy will-call"/will-call.csv
```

The script is read-only. It produces one row per paid dated line item (event,
show, name, qty, email, phone, paid, refunded, Square order), sorted by show
and surname. It takes its token from `SQUARE_ACCESS_TOKEN` or the Keychain item
`kenworthy-square-prod`. **Re-run it on the day:** sales continue up to the show.

## Open questions

1. When a rental is not ticketed (`is_ticketed = false`) or is fully private
   (`is_public = false`), should signing still create the unlisted listing, so
   the door and staff schedule see the booking? Or only for ticketed rentals?
2. Who makes payment links today, and from which item? If the venue makes the
   Square item by hand, part 2 needs the attach step. If it can use our "Create
   in Square", it doesn't.
3. Is "Rental will-call" for MBC accurate in our records? There is no rental
   request on file that we could see for MBC. The listing and the request may
   both be missing, not just the listing.

4. ~~What counts as "executed"?~~ Answered: e-signing **or** "Mark signed
   (offline)". On 2026-11-30 only 1 of 19 production rentals had ever been
   e-signed; contracts are signed on paper.
5. An unlinked blank contract cannot be marked signed. It has no request
   to hold the signature, so it must be linked to a request first (the
   existing "link" step).

## Verify

- A signed test rental on staging produces exactly one unlisted event and
  showings matching its Term. Running the trigger again creates nothing new.
  The event appears in neither the public feed nor the sitemap, and it does
  appear in the POS and Presales.
- A Square sandbox payment link on a mapped variation imports as confirmed
  rows, shows in Presales, scans at the door, and disappears after a Square
  refund.
- Before relying on the import in production, run it read-only against the
  real MBC orders: 157 tickets, 78 + 79, 0 refunds as of 2026-11-30.
