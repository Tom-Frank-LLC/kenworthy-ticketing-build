---
brief: history-centennial-tickets
title: History timeline shows each Centennial Series ticket in its own printed year
status: shipped
track: ux
date: 2026-12-08
shipped_in: ["#474", "#477"]
shipped_at: 2026-12-08
verified: true
---

# Centennial Series tickets on the History timeline

## Ask (Tom, 8 Dec 2026)

Put the Centennial Series ticket for a milestone's year on the empty side of the
History timeline, inside the gold Centennial frame. Example: 1999 has a
milestone, and the 1999 ticket is Fight Club.

## What the art is

Eleven tickets, one film per decade, each printed with a Kenworthy date
(Dropbox `site build/Website Graphics/100 yr tix/High Quality`, front and back, 1200x2700
JPEGs, served at 480 wide; the frame is `Copy of CentennialBorderGold.png`, 8100x12300,
transparent):

| Ticket | Printed date | First rule (#474): milestone it sat beside |
|---|---|---|
| The General | 1926-02-25 | 1926 (exact) |
| It Happened One Night | 1934-03-10 | 1935 |
| The Red Shoes | 1948-04-14 | 1949 |
| North by Northwest | 1959-05-20 | 1958 |
| Midnight Cowboy | 1969-06-16 | 1965 |
| Network | 1976-07-14 | 1979 |
| Who Framed Roger Rabbit | 1988-08-20 | 1987 |
| Fight Club | 1999-09-15 | 1999 (exact) |
| Little Miss Sunshine | 2006-10-15 | 2008 |
| Inception | 2010-11-17 | 2012 |
| Barbie | 2023-12-15 | 2024 |

Only two printed years match a milestone exactly. The first rule (#474, Tom
chose it) put each ticket beside **the milestone of its decade nearest the
printed year**.

**Current rule (Tom, 8 Dec 2026, after seeing #474 live): each ticket in its
exact printed year.** A ticket whose year has a milestone sits beside it (the
first in page order if the year has several); in production that is The General
(1926) and Fight Club (1999). Every other ticket gets a timeline row of its own,
with its year on the spine and a ticket icon, and no milestone card. Rows still
alternate sides, ticket rows included. Computed on the page (`timelineRows` in
`src/components/history/CentennialTicket.tsx`), not stored, so it follows
milestones as staff edit them.

## Decisions

- Front and back side by side inside the frame (Tom, trying this first; a
  tap-to-flip version was the other option).
- The frame is shortened (Tom: less empty space above and below the tickets).
  It is a CSS border-image, so the title band and corner flourishes keep their
  shape and only the plain side rails are compressed; 1000x1319 in the art's
  units instead of 1000x1519 (1318 since the 4:9 high-res scans). Slice rows were measured from the alpha channel.
- Desktop: the frame fills the empty column (max 26rem), against the spine.
  Phone: below the milestone card, max 20rem.
- Tickets show at most about 172 CSS px wide; the 480 px files (from the
  designer's High Quality exports, replacing the soft 284 px Medium ones) cover ~2.8x screens.

## Status

Exact-year rule shipped 8 Dec 2026, PR #477 (f75986a). Production web 859411f4 (rollback d96ec1d6); live History chunk byte-identical to the build; live page shows 38 rows, tickets beside 1999 and 1926 and nine ticket-only rows.

First version shipped 8 Dec 2026, PR #474 (b12a757). Production web dcabd307 (rollback 2d8e3cdf); live History chunk byte-identical to the build. Staging feb83687.
