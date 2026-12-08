---
brief: history-centennial-tickets
title: History timeline shows each decade's Centennial Series ticket opposite a milestone
status: built
track: ux
severity: P2
date: 2026-12-08
verified: false
---

# Centennial Series tickets on the History timeline

## Ask (Tom, 8 Dec 2026)

Put the Centennial Series ticket for a milestone's year on the empty side of the
History timeline, inside the gold Centennial frame. Example: 1999 has a
milestone, and the 1999 ticket is Fight Club.

## What the art is

Eleven tickets, one film per decade, each printed with a Kenworthy date
(Dropbox `site build/Website Graphics/100 yr tix`, front and back, 284x640
"Medium" JPEGs; the frame is `Copy of CentennialBorderGold.png`, 8100x12300,
transparent):

| Ticket | Printed date | Production milestone it sits beside |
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

Only two printed years match a milestone exactly, so the rule (Tom chose it) is:
**the milestone of the ticket's decade nearest the printed year**. It is
computed on the page (`ticketsByMilestone` in
`src/components/history/CentennialTicket.tsx`), not stored, so it follows
milestones as staff edit them. A decade with no milestone shows no ticket.

## Decisions

- Front and back side by side inside the frame (Tom, trying this first; a
  tap-to-flip version was the other option).
- The frame is shortened (Tom: less empty space above and below the tickets).
  It is a CSS border-image, so the title band and corner flourishes keep their
  shape and only the plain side rails are compressed; 1000x1319 in the art's
  units instead of 1000x1519. Slice rows were measured from the alpha channel.
- Desktop: the frame fills the empty column (max 26rem), against the spine.
  Phone: below the milestone card, max 20rem.
- The scans are only 284 px wide; on 2x screens each ticket shows at about
  170 CSS px, slightly soft. Larger exports from the designer would sharpen it.

## Status

Built, PR #474, on staging (820e559a, rollback 1930001c). Not in production.
