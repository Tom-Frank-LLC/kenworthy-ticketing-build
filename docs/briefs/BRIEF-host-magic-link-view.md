---
brief: host-magic-link-view
title: A one-off event host signs in by emailed link and sees their own production's sales, read-only
status: shipped
track: feature
severity: P2
date: 2026-11-05
shipped_in: ["#414"]
shipped_at: 2026-12-01
verified: true
evidence: supabase/migrations/20261105025356_host_view_at_aal1.sql; supabase/migrations/20261105073034_host_production_contract.sql; supabase/migrations/20261201014237_rental_listing_respects_production_link.sql; supabase/tests/admin_mfa (130 cases)
---

# Brief (for Claude Code): Magic-link, view-only sales window for one-off event hosts

**Requested by:** Tom. Hosts are one-off external renters. Chosen over (a) a
shared "event code" (an unauthenticated shared secret over sales and PII) and
(b) full password + MFA host logins (forces a one-off renter to install an
authenticator app, since MFA is on and TOTP is the only counted factor).
Decision: the magic-link session is **view-only**, which is what makes skipping
MFA defensible — assurance matches authority.

## The design, as briefed

1. **Split host RLS:** reads tolerate aal1, writes still require aal2. Do not
   weaken the writes. Staff/admin/superadmin unchanged.
2. **Don't force a host-only session through MFA.** `MfaGate` lets a host-only
   account (holds `host`, none of staff/admin/superadmin) through at aal1;
   `my_mfa_required()` reports "not required" for it. An account holding `host`
   *and* a privileged role still needs aal2, for the gate and for writes.
3. **Passwordless sign-in** at an unadvertised `/host/login`:
   `signInWithOtp({ shouldCreateUser: false })`, magic link or 6-digit code,
   non-enumerating, abuse-guarded.
4. **Invite a host by email** from `HostManagementTab`: create the account if
   absent with no password, grant `host`, assign the production, optionally send
   the first link.
5. **The host view is view-only.** No add/delete/hide showing, no comps, no
   production or `pass_processing_fee` edit, no Export Contacts. Attendee list
   is name · ticket type · checked-in; no email or phone.

Decisions as built (Tom's recommended defaults): (1) name · ticket type ·
checked-in, no contacts, no export; (2) link **and** code; (3) invite by email,
no password ever set; (4) see "Session lifetime" below.

Deferred, as briefed: a host write tier behind MFA; SMS as a second factor; the
comp-delivery fix (`BRIEF-comp-ticket-delivery.md`).

## What the build established

**An aal1 host was refused in three places, not one.** The brief named the aal2
guard in `is_host_of`. There were two more:

- the **restrictive** `"Signed-in sessions need their code"` policies
  (`session_ok()`, `FOR ALL`) on `tickets`, `host_event_assignments` and
  `profiles`, which veto every permissive policy, including the host ticket
  policy that has no guard of its own;
- `showing_attendees()`, which returned email and phone to hosts, so the
  "no contacts" decision had to be enforced in SQL as well, not just in the UI.

**A host's ticket reads cannot be column-limited on the table.** RLS works per
row, and column grants are per role (`authenticated`), not per kind of session.
So a host never reads `tickets` directly at aal1. The restrictive policy there is
**untouched**, and two narrow functions answer instead.

**The send-email hook already did half of part 3.** `send-auth-email` delivers a
magic link only to an account holding a sign-in role, and answers 200 either
way. So a buyer's account never gets a link, and the endpoint does not reveal
which addresses are hosts. That was already true of the public
`/auth/v1/otp` endpoint before this work.

## What was built

**Migration `20261105025356_host_view_at_aal1.sql`:**

- `is_host_of` / `is_host_of_showing` are **unchanged**. Every write policy,
  `check_in_ticket` (the door scanner) and comps in `create_ticket_order` keep
  the aal2 guard through them. This departs from the brief's suggested shape
  ("remove the guard from `is_host_of` and add it to each write policy"). The
  read allowance lives in two **new** predicates instead, `can_host_read` /
  `can_host_read_showing`, used only at the read sites below. If a read site is
  missed, the result is an empty view. Under the suggested shape, a missed
  write policy would have become an unguarded write.
- The new predicates are `is_host_of`'s body plus one way past the guard: the
  caller holds `host` and no staff/admin/superadmin role. The guard is inlined,
  following the per-row perf rule from `20261009003240`.
- Read sites opened, all scoped by assignment: `showings` ("Hosts can view
  assigned showings", rewritten); **new** host SELECT policies on `events`,
  `live_performances` and `movies`. Before this, an *inactive* production was
  invisible to its own host at any aal, and new events default to inactive.
  On `host_event_assignments`, the restrictive policy is split by command:
  SELECT allows `session_ok() OR host_view_session()`, and
  INSERT/UPDATE/DELETE keep `session_ok()` unchanged.
- `host_ticket_counts(showing_ids)` → sold / comps / checked in, confirmed only.
  `host_attendees(showing_id)` → name, ticket type, comp, checked in, purchased
  at. No contact columns. Callable by staff, or by a host of that showing.
- `showing_attendees()` (contacts, used by the export) is **staff only** now.
- `my_mfa_required()` is false for a host-only account.

**Client:** `/host/login` (`src/pages/HostSignIn.tsx`, `src/lib/hostSignIn.ts`);
`useAuth().isHostOnly`; `MfaGate` passes host-only sessions. `HostDashboard`
shows controls only to staff; a host gets Showings (per-showing sold / comps /
checked in) and Attendees, read-only. A signed-out visit to `/host` goes to
`/host/login`. The door scanner link is hidden from an aal1 host-only session,
because the database refuses a check-in there.

**Two existing bugs fixed on the way, because the host view depended on them:**
- `HostDashboard` read **every** visible showing and filtered client-side.
  Past showings are visible to everyone (~1,800), so PostgREST's silent
  1,000-row cap could drop a host's own showings. It now filters by production
  on the server.
- `HostManagementTab` named assignees from an unpaged `profiles` read, which
  hits the same cap (every guest buyer has a profile). An invited host would
  have shown as "Unknown User". Assignee names are now read by id, with email as
  a fallback.

**Onboarding:** `invite-staff` takes `host_assignment: { kind, id }` and
`send_sign_in_link`. With them, a new account is made with `createUser`
(confirmed, no password, no invitation email), granted `host`, assigned (with a
check first, because the table has no unique constraint) and sent a magic link
through GoTrue's ordinary `/otp`. The tier and target checks are the existing
ones. If the target already holds a privileged role, no link is sent and the
admin is told they use the staff sign-in. Audited as `host.invite`.

**Email:** the magic-link email now carries the code under the button, so a
host can open it on a phone and type the code on a laptop.

## Departures from the brief, and why

- **No Turnstile widget on `/host/login`.** Auth captcha is off on both
  projects, and the form is a thin client over the public `/auth/v1/otp`
  endpoint. A widget the server never verifies guards nothing: anyone can call
  the endpoint directly with the publishable key, today and after this change.
  The real guards are the ones already in place: the hook mails only role
  holders, and Supabase's per-address and per-IP email limits apply. Real
  Turnstile here means enabling GoTrue captcha **project-wide**. That would put
  a widget on staff password sign-in, forgot-password and the native apps too,
  so it is Tom's decision. `hostSignIn.ts` already reports a captcha refusal
  instead of a false "sent".
- **Hosts at aal2 get the read-only view too.** The brief removes the controls
  from "the host-only/aal1 session". Here they are shown to staff only, at any
  aal, because the host write tier is deferred. The database still honours a
  host's aal2 writes, as before; only the buttons are gone.
- **Revenue is not shown.** "Ticket-sales figures" is built as counts. A dollar
  figure that ignored tax, discounts, fees and refunds would disagree with the
  rental settlement. Add it once someone defines which figure a renter should
  see.

## Dashboard details and the contract (follow-up, 2026-11-05)

Tom, after the staging round trip passed: show the poster, description and
runtime; head the page "**Theatre Rental** Host Dashboard" with "Theatre
Rental" in the brand purple (`text-primary`, 5.6:1 on the page background by
calculation); and show the executed contract.

**Nothing linked a production to its rental request.** `rental_requests.linked_event_id`
existed from the first schema, for events only, and nothing read or wrote it (0 of 7
rows on staging). Rentals become live performances and films too. Migration
`20261105073034_host_production_contract.sql`:

- adds `linked_live_performance_id` / `linked_movie_id`; a CHECK allows at most one
  link per request, and partial unique indexes allow one request per production.
  If production already has two requests linked to one event, the migration stops
  there, which is the intent.
- `set_production_contract(kind, production_id, request_id | null)`: admin only
  (UPDATE on `rental_requests` is admin only, and the function runs as the
  caller). It moves the link and reports an unknown request rather than skipping it.
- `host_production_contracts()`: signed or not, signed at, by whom, PDF path. For
  staff, or a host passing `can_host_read`. Hosts still read no `rental_requests`
  row: contacts, admin notes and the invite token stay staff only.
- A `signed-contracts` storage policy through `can_host_read_signed_contract(name)`:
  a host reads the archived PDF of their own production's contract and no other
  file. The aal1 rule is `can_host_read`'s: host-only passes, host + staff needs the
  code.

**Where staff set it (Tom's choice): Admin → Rentals → Hosts.** Each assignment
row has a "Rental contract" picker (signed requests first), and the invite form
has an optional one. The link belongs to the production, so every host of it shows
the same one. Admins only; staff see a badge.

**On /host:** poster, runtime (hidden when the production's "show runtime" is
off) and description for everyone; a contract row reading "signed {date} by
{name}" with **View signed contract**, which opens a one-minute signed URL
through the existing `openSignedContractPdf`. A signing from before 2026-10-16 kept
no file; then it says to ask the Kenworthy for a copy. A linked contract that is
not signed yet reads "not signed yet".

Tests: `admin_mfa` +30 cases (127). Admin links at aal2; staff and aal1 admin
are refused. The aal1 host-only account reads its contract and only its own PDF,
and no request row. Host + staff at aal1, the ex-host and a patron get nothing.
Relinking moves the host's access; unlinking removes it; both constraints hold;
anon can call none of the functions. Without the migration the run stops at the
first new case. `src/pages/admin/HostDashboard.test.tsx` (8). Real staging data,
rolled back: an aal1 temporary host saw 1 contract and exactly its 1 PDF, not a
second request linked to another production, and 0 request rows.

**Meeting the rental listings work (#434–#436, 2026-11-30).** Main now writes
`linked_event_id` too: signing a rental creates its own unlisted event and links
it (`rental_signed_creates_listing`), and an admin can make it early with
`create_listing_for_rental`. That is the same meaning, so a host assigned to that
listing sees the contract with no picker step. But both skipped only when
`linked_event_id` was set, so a rental already linked to a film or live
performance from the Hosts tab would have gained a second link, the CHECK would
have refused the row, and **the signature itself would have failed**.
`20261201014237_rental_listing_respects_production_link.sql` makes the trigger
skip any linked rental and `create_listing_for_rental` refuse one with a message
(PT409). `admin_mfa` +3 cases (130); without the migration, two fail with 23514.
Relinking a rental from the Hosts tab leaves its auto-made listing in place,
unlinked: an admin's explicit choice, and the listing may already have sales.

On production the two `20261105…` migrations are older than ones already applied
there, so `db push` needs `--include-all`. They run before
`20261201014237`, in filename order.

## Getting back in: a fresh link (follow-up, 2026-11-30)

Tom kept the first email and clicked it again 25 days later; it failed, and
unassigning and reassigning himself sent nothing. Both were working as built,
and both were a dead end for a renter:

- A sign-in link works once and expires; his had been used on 5 Nov. The email
  never said where to go next time.
- **Assign a Host** only wrote the assignment. Only the invite form sent email.

Fixed:
- The magic-link email for a host (one whose redirect is `/host`) now ends
  "This link and code work once. Next time, sign in at …/host/login"
  (`hostSignInAgainUrl`, `_shared/auth-email.ts`). Other auth emails are unchanged.
- Each row in Hosts has **Email a sign-in link**, and Assign a Host has an
  "email them a sign-in link" checkbox (on by default). Both call `invite-staff`
  with `resend_host_link_for: <user id>`. The function reads the address from
  auth, not from the profile: a profile's email is its owner's to edit (audit
  H1), and on the invite path an address that matched no account would create
  one. It refuses a staff account (staff use the staff sign-in), a non-host, and
  a host with no production. Audited as `host.sign_in_link`.

Also found: the staging site had been redeployed from `main` nine times since
5 Nov, which removed `/host/login` (the app's own 404; the server still answers
200). It stays fragile until this PR is on `main`.

## Session lifetime (Decision 4)

Left at the Supabase default. Session settings are project-wide, so shortening
them for hosts would shorten them for staff too. Revocation does not depend on
session length anyway: every host read checks the assignment, and on the aal1
path the `host` role, live. Removing either empties the view on the next load.
Removing the role also stops token refreshes (`refuse_roleless_access_token`).

## Tests

- `supabase/tests/admin_mfa` (97 cases, full migration replay): aal1 host-only
  reads its assignment, the hidden showing, the inactive production, counts and
  attendees; reads **no** ticket rows and **no** contacts; is refused adding,
  changing or deleting a showing, editing the production / fee, issuing a comp,
  checking a ticket in, and adding or removing an assignment. Host + staff at
  aal1 gets nothing. An ex-host (assignment left, role removed) gets nothing.
  A patron gets nothing. Anon can call none of the new functions. aal2 host
  writes still work; contacts are staff only. Structural checks extended to the
  new predicates.
- `src/components/mfaGate.test.tsx`: host-only passes at aal1 with the switch
  on, even with an enrolled factor; host + staff is still asked for the code or
  sent to enrol.
- `src/lib/hostSignIn.test.ts`: the same answer for a host, an unknown address
  and a rate-limited repeat; transport and captcha failures reported.
- `auth_email_test.ts`: a magic link carries the code; a recovery email never
  does. `invite-staff/host_assignment_test.ts`: only the three production tables.

**Exercised on staging 2026-11-05:** Tom ran the real magic-link / code round
trip and reported it successful. Not yet exercised: a host opening the signed PDF
through the storage API from a browser (the policy is proven in SQL, against the
real storage schema). That needs a host signed in on staging with a linked,
archived contract.

## Shipped (2026-12-01)

Merged as #414 (`e674a31`). Production, in this order:

- `db push --include-all`: the three migrations above (the two `20261105…` files
  were older than migrations already applied there). Before it: 0 rentals had an
  event link, so the unique indexes could not abort.
- `invite-staff` v16 (rollback v15), `send-auth-email` v33 with `--no-verify-jwt`
  (rollback v32).
- Worker `ae959073` (rollback `340a574b`). Production matched main before the
  deploy (`compare-prod-chunks.mjs`: identical apart from the known `dist-*` name
  collision, checked by content). `/host/login` renders on kenworthy.org.

Not yet exercised on production: a real host's emailed link, the resend button,
and a host opening a signed PDF through the storage policy.

## One way to assign a host; the contract shown, not chosen (follow-up, 2026-11-30)

Tom, after testing on staging: the Hosts tab had two ways to make a host and a
contract picker that looked like a second assignment.

- **"Assign a Host" (search an account, then pick a production) is gone.** It dated
  from June: it searched display names among the first 1,000 profiles (every
  guest buyer has one), so a renter usually wasn't findable, and its only other
  use, making a staff member a host, has no purpose, since staff already see every
  production. The email form, which finds or creates the account by address,
  takes the name "Assign a Host".
- **The contract picker left the form.** A rental signed since #434 links itself
  to the listing it creates, so a host assigned to that listing gets its contract
  with no step at all.
- **On a host row, a linked contract is shown, not offered.** "Contract signed"
  plus a Change button for admins. The picker appears only for a production with
  no link (a rental signed before 2026-11-30, or a production made by hand), and
  lists only contracts linked to no production. It used to list every rental, so
  another production's contract could be picked, and picking it silently moved it
  off that production.

## A code, not a link; /host/access (follow-up, 2026-11-30)

Tom's design for the host email, replacing the one-click link:

> **Your event dashboard access** · *event name* · **Access code** 482913 ·
> "Use your one-time access code, or request a new one, at the link below to
> review your event details and ticket sales." · [Access event dashboard] ·
> the access page's address

- Subject "Access your Kenworthy event dashboard". The button and the written
  address go to **/host/access**, not to the token: no one-click link, and no
  token URL to paste. Only a host's email takes this shape (send-auth-email
  knows it by the request's redirect to /host). Every other magic link is
  unchanged.
- The event names come from the host's assignments, read by the hook as
  service_role (`hostEventNames`). On any failure the email goes without them.
- **/host/login is now /host/access** ("Event Host Access"). The old address
  forwards, because emails already sent name it. Emails send the host to
  /host/access too.
- **"I already have a code"** on the page: a host arriving with a code from an
  email types their address and the code, and nothing is sent. Asking for a new
  code would replace the one they have.
- Wording elsewhere follows: the Hosts tab button is **Send host access link**,
  and the page button is **Email me an access code**.

Trade-off, Tom's call: a host now types their address and a six-digit code
rather than clicking once. A code that sat unused past its expiry gets "request
a new one", which the email tells them.

## Team feedback, 1 Dec 2026: event info folds; tickets by type

- **Event info is folded by default** behind "Show event info". On a phone the
  poster and synopsis filled the screen above the sales figures.
- **Tickets sold by type.** Renters ask for the total and how many of each kind.
  `host_ticket_types(uuid[])` (migration `20261201175956`) counts confirmed,
  non-comp tickets by price tier name and discount label. It uses the same rows
  and guard as `host_ticket_counts`, so the types add up to "tickets sold". This
  was checked on production data: 42 upcoming showings, 756 tickets, 0
  mismatches. Untiered sales are named for what they are: "Payment link" (Square
  sells one variation per showing, so there is no type to report), "Film pass",
  or "No ticket type" (sold before the showing had tiers). The dashboard shows
  the split for the whole production under the totals, and per showing.
