# Findings: "after a missing ZIP, later attempts aren't recognised" (Nov 2026)

**Date:** 2026-11-28 · **Status:** diagnosis only, nothing changed. **Not yet
confirmed**: the refusal that stopped the four callers is visible only in
function logs, which this session could not read (see "What would settle it").

## The report

A staff member at the theatre could not buy Wildwood tickets on their phone.
They left the ZIP blank the first time, were prompted for it, and later
attempts on the same browser "weren't recognised". It worked on a laptop.
There were 4 similar calls over two days, against 150+ successful sales.

## What was tested (staging code, Square sandbox, localhost)

The same sequence, with the CVV-911 decline card so that reaching the
charge step is visible without a real sale:

| step | desktop Chrome | 390px wide (phone layout) |
|---|---|---|
| Pay with ZIP blank | Square's form refuses it in the browser ("Enter a valid zip code"). **No request reaches our server.** | same |
| Add ZIP, Pay again | reaches the server; Square's decline comes back | reaches the server (then hit the seat bug below) |

So the missing-ZIP-then-retry sequence does not break checkout in Chrome.
The client side handles it (`GuestCheckoutForm.handleSubmit` re-validates and
re-tokenises; `Showing.submitPurchase` replaces the idempotency key and the
Turnstile token after any failed server attempt). Not tested: real iOS
Safari / Android Chrome (keyboard, card AutoFill into Square's iframe, a
Turnstile challenge on a phone).

## What production recorded (read-only)

- **No ZIP-related decline at all** in the window (no
  `ADDRESS_VERIFICATION_FAILURE` / `INVALID_POSTAL_CODE`). Every failure is
  `CVV_FAILURE`, `CARD_EXPIRED` or `GENERIC_DECLINE`.
- **Every buyer with a recorded decline since 11-22 went on to buy.**
- **No guest account was created without ticket rows.** Accounts are made
  after the bot check, pricing and availability but before the pending rows,
  so the callers' attempts stopped *earlier*: in the browser, or at a refusal
  among the bot check (403), contact validation, pricing (400), availability
  (409) or rate limit (429). None of these writes a row.
- One buyer matches the staff member's story: on 11-27 at 20:16, three tries
  in a minute for the 11-28 Wildwood (`CVV_FAILURE`, then two
  `GENERIC_DECLINE`), then a success at 21:32. Each try reached Square, and
  the bank refused the card. A run of generic declines right after a
  wrong-CVV attempt is a common issuer pattern. **Unconfirmed that this is the
  staff member.**

## Separate bug found: a declined reserved seat can never be sold again

`tickets_showing_id_seat_id_key` is `UNIQUE (showing_id, seat_id)` with no
status condition, on both staging and production. A declined order's rows
are marked `failed` and keep their `seat_id`, so the seat is blocked from
then on: the seat map shows it free (the availability check ignores `failed`
rows), and every attempt on it returns "Someone just took one of those
seats". Reproduced on staging (seat M20, `b7caf083…`). **Latent in
production**, which has 0 failed rows on reserved-seat showings so far.
Wildwood is general admission (`seat_id` null; nulls don't collide), so this
is not the callers' problem.

## Smaller things seen

- At phone width the sticky "Continue" bar overlaps the Pay button, and
  "Continue" only scrolls back to the order summary.
- Our copy of Square's error ("Postal code is not valid") stays on screen
  after the ZIP is fixed, until the next press.

## What would settle it

1. The `ticket-checkout` function logs for the two days of calls: the status
   of each refused request (403 bot check, 409 availability, 400
   validation/pricing, 429 rate limit), plus `[ticket-checkout] turnstile
   rejected: [...]` lines with Cloudflare's error codes.
2. From the client: the time of their failed attempt, phone and browser
   (iPhone Safari? in-app browser?), and the exact words on screen after
   adding the ZIP. Did the button say "Checking your browser…"? Was there a
   red box?

## Update 2026-11-28: the staff member's own attempt

The staff member said they tried at about 4:30 PM, that the card may have
autofilled the wrong CVV, and that the error mentioned the ZIP. Production
for that time (read-only):

| PT | result | showing |
|---|---|---|
| 11-28 16:32:13 | failed, `CVV_FAILURE` (2 tickets) | Wildwood 11-28 (`5ab1fd`) |
| 11-28 16:32:30 | **confirmed**, same buyer, new idempotency key | same |

The server's message for `CVV_FAILURE` is fixed in
`_shared/public_errors.ts`: "The card's security code didn't match". A ZIP
sentence can only come from a postal-code decline code (none recorded), or
from the browser before any request: Square's in-field "Enter a valid zip
code" and our copy "Postal code is not valid" on the press with the ZIP
blank. `GuestCheckoutForm.handleSubmit` replaces all field errors on each
press (`validate()` → `setErrors(newErrors)`), so the ZIP text is gone by the
time the decline banner appears. Most likely sequence: blank ZIP (browser
refusal, ZIP message) → ZIP added, autofilled CVV wrong (security-code
decline) → corrected → sold 17 seconds later. Nothing here points to a
wrong message or a cache.
