---
brief: square-door-admissions
title: Pass holders let in at the door on the Square register count as attendance on the showing they came to
status: built
track: data
severity: P1
date: 2026-12-07
verified: false
findings: FINDINGS-square-sales-mirror.md
---

# Door admissions from the Square copy

Piece 3 of BRIEF-square-sales-mirror. Tom said go ahead, 7 Dec 2026.

## Why

At the door a pass holder (Kenworthy Film Pass, Free Film, MET, Silent,
festival and event passes) is rung on the Square register as a $0
"… Redeemed" line. None of it reached the platform: since August, one
`film_pass` admission against about 1,500 people admitted this way
(FINDINGS §1, §3). The ticket-holder list undercounted every film by them.

## What the copy holds (production, read-only, 7 Dec 2026)

- All redemption items sit in Square's **"6 Redeem"** category
  (`EQ4O7TBVLAHA2BGDVW22M55P`) except **French Film Pass Redeemed**
  (Oct 2023, no category, `GRZ5EQYQ3SVO6SIXIUY4LDAQ`). 7,477 lines since 2022,
  ~17,900 people (a line can admit several: one 11 Sep line admitted 95).
- Kenworthy Film Pass Redeemed has variations **Regular**, **Red** and
  **Green/Yellow**: pass colours, kept as the variation name.
- $0 orders count as paid in the copy, at the moment they were rung
  (`paid_at` within 6 s of `created_at` on every one).
- A few were refunded by a return order (8 return lines, 121 people); a line's
  admitted count subtracts those.

## Placement (first that applies)

| how | rule |
|---|---|
| staff | an admin chose the showing, or set the line aside as not a showing |
| exact | the same Square order also sold a ticket we imported (`tickets.square_import_ref sq:<order>:…`) |
| window | a showing started between 1 h after and 2 h before the line was rung (the line falls 2 h before .. 1 h after a start) |
| needs a show | none of the above: on the admin list |

- **Archive rows lose to real showings.** The imported history (`is_archival`,
  `historical_screening_id`) duplicates real showings for 2022–25; without this
  rule ~3,500 lines had two candidates that were the same screening. Archive
  rows are used only when no real showing fits (100–200 lines a year, 2022–25).
- **Back-to-back showings:** the next one starting no earlier than 30 min
  before the line (people redeem on the way in, up to 30 min late), else the
  latest one already started. Two real candidates: 21–46 lines a year.
- Cancelled showings are never chosen.

## Capacity: not counted (Tom to decide)

These are **attendance only**. They are not ticket rows, so
`enforce_showing_capacity`, tier limits, sold-out and every "sold" count are
unchanged. Counting them would mean seats online stop being sellable as
people are let in at the door, in the last two hours before a show, which
changes what patrons can buy. The ticket-holder list shows them **beside**
the seat count ("+ 9 on a pass at the door"), never in it. If Tom wants them
to take seats, that is a separate change to the capacity trigger, and it needs
thought about timing (they are rung as people walk in).

## Built

- Migration `20261207180452_square_door_admissions.sql`:
  - `square_admission_catalog` (seeded as above), admin read;
  - `square_admission_assignments` (order + line → showing, or null = not a
    showing), admin read/write by RLS;
  - `square_door_admission_lines(from, to)`: the placement, internal;
  - `square_door_admissions(showing ids)`: people per showing and pass, for
    **staff** (counts only, no money; the ticket-holder list is opened at the
    box office too);
  - `square_door_admission_review(from, to)`: lines for a date range with the
    showing and how, for **admins**.
  Computed on read, nothing copied: a refund, a corrected showtime or a staff
  choice shows at once.
- Ticket-holder list (`AttendeeSheet`): a "+ N on a pass at the door" badge and
  a line by pass. A failed read shows nothing, never "0".
- Admin → Film Passes → **Door admissions**: a month or year, people placed
  (by rule), the **Needs a show** list with a showing picker (showings within
  12 h of the line) or "Not a showing", and staff decisions with Undo.

## Verification

- Staging, rolled back: synthetic lines placed as designed: window (1
  candidate), back-to-back to the later show (40 min after the first started),
  back-to-back to the earlier (20 min after), a partly refunded line (3 − 1),
  a stray, a staff placement and a staff set-aside; a cancelled (unpaid) order
  ignored. Per-showing counts the same for admin and staff-only users.
- Staging access: a patron is refused all three functions and the table; staff
  get counts, are refused the review, the internal function and writes.
  `anon_surface/surface.sql`: 0 rows.
- Production, read-only, the migration's query verbatim (catalog inlined):
  **since 1 Aug 2026: exact 76 lines / 120 people, window 484 / 1,288, needs a
  show 4 / 108 (the 11 Sep comp batch of 100 among them): 92.9% placed**,
  agreeing with FINDINGS §3 (93%; FINDINGS' 1,470 was people, and the copy has
  grown since 4 Dec). Earlier years: needs a show 2022 189 lines / 530 people,
  2023 357 / 762, 2024 328 / 989, 2025 60 / 357, Jan–Jul 2026 16 / 48.
- vitest 1,467 passed; tsc clean.

## Not done

- Lines placed automatically cannot be moved from the screen; only "needs a
  show" lines can be chosen (Undo is for staff decisions).
- Not on Box Office → Today or the Listings sold badge. Box Office → Today is
  piece 4's screen.
- Older years have many lines with no showing in the window: most likely
  screenings missing from the platform before it existed (2022–24). They wait on
  the list; nothing is guessed.
- **Overview:** "6 Redeem" starts with 6, so `bucketFor` files it as tickets,
  so Tickets Sold on the Overview very likely counts these $0 admissions
  (not measured). Flagged for piece 4 (reports); not changed here.
