---
brief: donor-address
title: Donors can add their mailing address to their donor record at checkout, and it reaches Little Green Light
status: shipped
track: feature
severity: P2
date: 2026-12-06
shipped_in: ["#460"]
shipped_at: 2026-12-07
verified: true
---

# Donor mailing address

## Why

From the team (Dec 2026): online gifts reach Little Green Light, "but they're
difficult to merge without more info than a name". The sync matches an LGL
constituent by email only (`findConstituentByEmail`), so a donor LGL already
knows under another email, or only by post, arrives as a new constituent with
a name and an email. An address is what lets staff see it is the same person.

## What patrons see

On the Donate page, and on ticket checkout whenever a gift is on the order:

> ☑ Add my mailing address to my donor record
> Optional. It helps us keep accurate donor records and thank the people who
> support the Kenworthy.

Ticking it shows Street address, City, State and ZIP code, all four required.
Ticked by default, on both the Donate page and a gift added to tickets (Tom,
7 Dec 2026; it opened unticked when first shipped). A donor who would rather
not give it unticks the box. Nothing is asked for on tickets alone.

**Wording.** The team suggested "Want this gift to be tax deductible?". Tom
chose the donor-record wording instead (6 Dec 2026): a gift is deductible with
or without an address, and the page already says "Tax-deductible", so the
suggested question would imply otherwise.

## How

- `donations.donor_street / donor_city / donor_state / donor_postal_code`
  (migration `20261207035459`), with CHECKs: all four or none, and length caps.
- `readDonorAddress` (`_shared/donations.ts`) validates for both
  `square-donation` (`donorAddress`) and `ticket-checkout` (`donor_address`).
  Ticket checkout checks it *before* the charge, because its gift row is written
  after the charge and must not be refused then.
- `syncDonationToLgl` (`_shared/lgl.ts`):
  - new constituent: `street_addresses: [{ street, city, state, postal_code,
    is_preferred: true }]` on the create;
  - constituent LGL already had: after the gift, `GET
    /constituents/{id}/street_addresses`, and `POST` the address (not preferred)
    only if no existing one has the same street and 5-digit ZIP. A failed read
    adds nothing;
  - an address that does not go in never fails or repeats the gift; the row
    keeps the gift id and `lgl_sync_error` says to add it by hand. Admin → LGL
    shows that note, and the address, on the row.
- Field names come from LGL's API docs (read 6 Dec 2026). `street_address_type_id`
  is left unset so LGL uses the account's default.

## Verification

- Deno: `readDonorAddress` cases; `syncDonationToLgl` against a stand-in LGL
  (fetch replaced): address on a new constituent, added to an existing one only
  when new and never as preferred, failure leaves the gift synced with a note,
  no address sends none.
- vitest: both forms send the address only when ticked and whole, and refuse
  half of one before the card.
- Staging: migration applied; rolled-back inserts show the CHECK accepts a whole
  address or none and refuses a street alone; deployed `square-donation`
  answered a half address with 400 "Please add your city, ZIP code, or untick…"
  before any bot check or charge.
- **Not exercised:** a real LGL write (LGL has no sandbox; staging has no LGL
  key), and a full sandbox donation through the page (it stops at Cloudflare's
  human check, which I don't complete). The first production gift with an
  address is the real test: check its constituent in LGL.

## Shipped (7 Dec 2026)

Migration `20261207035459` applied to production; `square-donation`,
`ticket-checkout` and `lgl-sync-donation` deployed (rollback v46, v64, v26);
web version `84f74b2b` (rollback `5cf2eae1`). On production, `square-donation`
answered a street-only address with 400 "Please add your city, state, ZIP code,
or untick…" before any charge. Still to see: the first real gift with an
address, and its constituent in LGL.
