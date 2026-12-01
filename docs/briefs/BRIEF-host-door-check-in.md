---
brief: host-door-check-in
title: Let an event host check their own ticket holders in at the door
status: queued
track: feature
severity: P3
date: 2026-12-01
verified: false
---
# Host door check-in (revisit later)

Parked on 1 Dec 2026 (Tom: "add option 3 as something to revisit later").
Nothing here is built.

## The gap

A host signs in by emailed code (`/host/access`). That session is **aal1 and
read-only by design** (migration `20261105025356_host_view_at_aal1`): hosts
can see sales and ticket holders for their own production, and every write is
refused. So a host running their own door cannot mark anyone as in:

- the door scanner is hidden from an aal1 host (`canScan` in
  `src/pages/admin/HostDashboard.tsx`), and `check_in_ticket` refuses the
  claim at aal1 through `is_host_of_showing`;
- the tap-to-check-in on the ticket holders list
  (`check_in_ticket_by_id`, migration `20261201070650`) is **staff only** on
  purpose;
- the host dashboard's Ticket holders tab is display only.

Today, if Kenworthy staff are not working the door, the host uses the printed
will-call list (**Print list** on the ticket holders sheet) and ticks names off
by hand. The check-ins are then not recorded anywhere.

## What it would take

One deliberate exception to "a host's emailed-code session writes nothing":

1. Allow `check_in_ticket_by_id` (and `undo_ticket_check_in`) for the host of
   the ticket's showing, at aal1. Check `is_host_of_showing` against the
   ticket's own `showing_id` inside the function. Never accept a showing id
   from the caller.
2. Give the host dashboard's Ticket holders tab the same tap-the-name and
   Check in controls as the staff list (`src/components/admin/AttendeeSheet.tsx`).
3. Possibly allow the QR scanner for hosts at aal1 too, through the same
   exception in `check_in_ticket`.

## Questions to settle first

- **Is aal1 enough for a write?** An emailed code proves the inbox, nothing
  more. The worst a stolen host session could do is mark tickets for that one
  production as checked in (or undo it). It could not read contacts beyond
  what the host already sees, or touch money. Is that acceptable?
- **Time limit.** Should host check-in work only on the day of the show, or
  within a few hours of the showtime?
- **Who is at the door?** If Kenworthy staff always work it, this is never
  needed. That is the deciding question.
