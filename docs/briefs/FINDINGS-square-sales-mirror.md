# What Square holds that the platform does not, and how Square counts a sale

**4 Dec 2026.** Read-only measurements against the production Square account,
made while planning BRIEF-square-sales-mirror. Scripts were throwaway; the
reusable check is `scripts/square-mirror-reconcile.mjs`.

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

**Rule:** an order is a sale if it is OPEN or COMPLETED and has a tender that is
not FAILED or VOIDED (and not NO_SALE). It is dated by the first such tender's
`created_at`, in venue-local time.

Summing sale lines' `gross_sales_money` under that rule, by month, against the
Reporting API's `ItemTransactions.sales_gross_amount` (RECOGNIZED):

| month | ours | Square | |
|---|---|---|---|
| Mar 2023 | $29,410.45 | $29,410.45 | exact |
| Dec 2024 | $57,332.00 | $57,332.00 | exact (after the wallet fix below) |
| Oct 2026 | $57,568.75 | $57,568.75 | exact, and per sales channel |

Returns (`gross_return_money` on COMPLETED return orders, by the return
order's `created_at`) matched in all three months ($24.00, $119.00, $66.20).

Rules that look right and are wrong:

- **COMPLETED only, by `created_at`:** Oct 2026 $50,842.75, $6.7k short. An
  invoice is created weeks before it is paid ($8,700 of October's sales were
  orders created earlier), and some paid orders stay OPEN.
- **Card status CAPTURED required:** Dec 2024 $160 short. Cash App Pay
  (`WALLET`) and Afterpay (`BUY_NOW_PAY_LATER`) tenders carry no status at all.
- **By `closed_at`:** Oct 2026 $57,187.75; a paid order left OPEN has no
  `closed_at`.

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
