# What Square holds that the platform does not, and how Square counts a sale

**4 Dec 2026.** Read-only measurements against the production Square account,
made while planning BRIEF-square-sales-mirror. Scripts were throwaway; the
reusable check is `scripts/square-mirror-reconcile.mjs` (expect Dec 2023 and
Jan 2024 to differ by $21, §2).

## 1. The audit: every Square order since 1 Aug 2026

All OPEN and COMPLETED orders since 1 Aug (≈$310k), each line classified
against what the platform has.

| | Square | Platform | Gap |
|---|---|---|---|
| Ticket lines on linked variations | — | imported by #453 | none now |
| Donations (website) | 325 lines | 287 in `donations` | the 38 others ($89.56) were all FAILED payments: **no gap** |
| Film passes sold | ≈208 (register ≈166, Square Online ≈42; Kenworthy Film Pass 125, Silent 34, French FF 34, Roots 12, MET 3) | 30 `film_pass_orders` (website) | ≈208 |
| Pass / free-film admissions (`… Redeemed`, $0) | ≈1,470 | 1 `film_pass` admission | ≈1,470 |
| Ticket lines on items never linked to a listing | ≈1,450 lines, $14.9k, almost all 1 Aug – 3 Sep (Dust Bunny, The Invite, SF Scottish Fiddlers, Roger Rabbit, Hadestown variants) | — | past shows only; ≈360 of them are not tickets but items set up as EVENT type (a beer, prop bags, bulk popcorn) |
| Concessions and other register items | ≈$112k | `concession_sales` empty since Aug | Box Office → Today shows $0 |
| Invoices (rentals) | $715 catalog + custom amounts | not compared with `rental_requests` | unchecked |

## 2. How Square counts a sale (the `paid_at` rule)

The copy has to agree with Square's own reports, and an earlier attempt to sum
orders ourselves under-reported by 35% (FINDINGS-square-reporting-api.md), so
the rule was measured, not assumed.

**Rule (final, 5 Dec 2026):**

- **COMPLETED**: always a sale, dated by its last payment of any status; no
  payments → `closed_at`.
- **OPEN**: a sale once payments that went through (not FAILED, VOIDED or
  CANCELED; not NO_SALE) cover `total_money`, dated by the payment that
  covered it. A $0 order with no payment counts at `created_at`.
- Anything else: never.
- Cash App Pay (`WALLET`), Afterpay (`BUY_NOW_PAY_LATER`) and ACH tenders carry
  no status on the order. Their status is the payment's (`GET /payments/{id}`),
  looked up for OPEN orders only: 159 in all of history, 5 of them FAILED.

**Result**, after the full backfill to production: summing sale lines'
`gross_sales_money` by `paid_at`'s venue-local month equals the Reporting API's
`ItemTransactions.sales_gross_amount` (RECOGNIZED) **to the cent in 55 of 57
months** (Mar 2022 – Nov 2026). Returns matched in all 57. The other two months
are one $21 sale: rung at 11:59 PM on 31 Dec 2023, card captured at 12:01 AM.
Square dates a sale by card **capture**, which is in the Payments API and not on
the order; capture lags the tender only for offline or held (tab) payments, and
this is the only one in 57 months to cross a month boundary. Looking up every
payment's capture time (~150k calls) was not worth $21 once in five years.

**How the rule was found.** The first version (first good payment, OPEN or
COMPLETED) matched the three months it was tried on, then the full backfill
showed 10 of 57 months off. Each was traced to individual orders by comparing
per day, then per item variation, against the Reporting API:

| gap | cause | rule change |
|---|---|---|
| Apr 2026 +$4,485.50 / Aug 2026 −$4,497.50 | rental invoice: $3,057.50 deposit 28 Apr, balance 17 Aug; Square counts it in August | COMPLETED dated by last payment; OPEN by the payment that covers the total |
| Sep 2024 −$45, May 2025 −$16 | offline card payments declined after the order completed (tender FAILED, order COMPLETED); Square counts them | COMPLETED counts whatever the tender status |
| Dec 2025 −$90, Apr 2026 −$12 | Square Online orders 100% discounted: OPEN, $0 total, no tender | OPEN with nothing to pay counts |
| Sep 2024 +$160, Apr 2024 +$16, Dec 2023 +$8, Jan 2024 +$8 | Afterpay / Cash App Pay payments that FAILED, shown on the order with no status | read the payment's status |
| Dec 2023 +$21 / Jan 2024 −$21 | card capture after midnight | not fixed; documented above |

Rules that look right and are wrong:

- **COMPLETED only, by `created_at`:** Oct 2026 $50,842.75 vs Square
  $57,568.75. An invoice is created weeks before it is paid, and a paid order
  can sit OPEN.
- **By `closed_at`:** Oct 2026 $57,187.75. Square Online orders close when
  picked up, weeks after payment, and a paid OPEN order has no `closed_at`.
- **Card status CAPTURED required:** Dec 2024 $160 short; wallet tenders have
  no status.

Other facts found on the way:

- Square holds one location, created 9 Mar 2022; the first order is
  28 Mar 2022. Completed orders: 2022 11.6k, 2023 27.8k, 2024 28.9k, 2025 31.2k.
- An original order that later had a return carries `return_amounts`; the
  itemised return itself is a separate order with `returns[]`. 263 of 3,126
  October orders had `return_amounts`, 4 were return orders.
- Average order JSON is ≈3.3 KB; the copy keeps columns, not the JSON.
- A catalog search page can list a variation both inside its item and on its
  own. The first staging run failed on that ("ON CONFLICT DO UPDATE command
  cannot affect row a second time"); the write now keeps one copy.

## 3. Door admissions against showtimes

Every `… Redeemed` line since 1 Aug (1,470), against our showings' start times:

| window around a showing's start | lines placed |
|---|---|
| same order also sells a linked ticket (exact) | 108 |
| 90 min before to 30 min after | 1,190 (81%) |
| 2 h before to 1 h after | 1,362 (93%) |

No line ever had two showings in its window: one screen. Outside the wide
window: one order on 11 Sep at 8:41 PM (95 Free Film + 5 pass, 1 h 41 min after
*Michael* started at 7 PM, apparently a comp group rung after the show), and 8
strays. Breakdown by item: Kenworthy Film Pass Redeemed 1,010 (891 Regular,
119 "Red"), Free Film Redeemed 344, Silent Film Pass 109, MET 4, FFF 3.

## 4. Which Square items are passes (piece 2, 5 Dec 2026)

Read from production's copy: every item whose name or variation mentions a
pass, a redemption or a punch card, across all history
(`square_sale_lines`, grouped by item and variation).

**The platform's pass records are not where passes live.** On 5 Dec 2026
production had 99 `user_film_passes` rows: 90 blank stickers never activated
and 9 "first test pass" stickers. No pass had ever been activated for a buyer
and `film_pass_redemptions` was empty. `film_pass_orders` held the website's
own ~30 orders. Every pass the theatre sells and every admission it takes on
one is in Square, so pass sales are read from the copy, not copied into those
tables (which would invent balances and pickups nobody owes).

**Pass items.** Most are in the category "9 Film Passes"
(`YYYDADWWCPCV56NBPUX3XDOD`): Kenworthy Film Pass (`R7OJ4F…`, since Mar 2023),
MET Live in HD member pass, the Silent Film Festival passes (a new item each
year: 2023, 2024, 2025, 2026), the 2026 French festival pass, Roots of a
Nation, and the 2023–24 Movie Night gift card (redeemed as "Movie Night Gift
Pass Redeemed"). Six pass items sit outside it and are listed by id in
`square_pass_catalog`: the first Kenworthy Film Pass (Apr 2022 – Mar 2023,
under "6 Film Tickets"), the French festival passes for 2022 and 2023 (no
category) and 2024 and 2025 (under "6 Rental Tickets"), and The Hunger Games
Pass (Dec 2025, no category). The "MET Live Pass" category is empty.

**Not passes.** "Star Wars Week: Original Trilogy" (Dec 2024) and "The Lord of
the Rings Week" (Dec 2023) sold one "General Admission" line for a week of
screenings and had "… Pass Redeemed" lines at the door, but in Square they are
ticket items; they stay with tickets. There is no pass item for the Dec 2024
Hunger Games run that "Hunger Games Pass Redeemed" (Dec 2024) refers to.

**Sources.** `square_orders.source_name` over all history: none (register,
122k), Square Online (22k), Point of Sale (register, since Sep 2026, 5.7k),
Kenworthy Website (this platform, since Aug 2026), Checkout Link (payment
links until Nov 2025), Invoices, Square Online Store (2022), Payment Links
(since Nov 2025), and one each of QR Code and terminal. `square_sale_channel()`
maps these.

**The website's own sales are in the copy too,** so reading only the copy
counts each once. Since 1 Aug 2026 the copy's website counts equal
`film_pass_orders` for the Silent (14), French (9) and MET (3) passes. The
Kenworthy Film Pass shows 10 against 11 paid orders: the first, 19 Aug 2026
(payment `hwiZu7…`), was sent to Square as a payment on an order with no line
items, so Square counts it as an unitemised sale and so does the copy. The
report follows Square, which is also what the QBO export reads.

**Totals by year** (sold, all channels): 2022 87, 2023 438, 2024 504,
2025 687, 2026 to 4 Dec 531.
