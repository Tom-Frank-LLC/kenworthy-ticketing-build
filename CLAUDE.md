# CLAUDE.md

Project context for the Kenworthy ticketing platform. Read this before
changing anything.

Every rule here carries its reason. A rule without a rationale gets argued
away by the next plausible-sounding case, so if you find one that no longer
holds, correct it here rather than quietly working around it.

## What this is

A ticketing and operations platform for the Kenworthy Performing Arts Centre,
a 1926 single-screen theatre in Moscow, Idaho. It sells tickets, film passes,
concessions and donations; runs the box office (`/admin/pos`) and door scanner;
and handles theatre rentals, staff scheduling and Square/Mailchimp/LGL sync.

React + Vite + TypeScript + Tailwind on Cloudflare Workers, with Supabase
(Postgres + Auth + 35 edge functions) behind it.

**Patrons are meant to be `anon`, but `authenticated` does not mean staff.**
Member login was removed from the UI, yet checkout still creates a confirmed auth
account for every guest buyer, and "forgot password" works for any account. So
any ticket buyer can hold a session with no role. Gate on `has_role(...)`, never
on the presence of a user. Policies shaped `user_id = auth.uid()` were written for
patrons and are still reachable by them. See H1 and M1 in
`docs/AUDIT-security-2026-10-06.md`.

## Environments

| | staging | production |
|---|---|---|
| Supabase ref | `rpqzrpboyhshdrfdwayk` | `vlmslygnimfbamrtwvyo` |
| Worker | `kenworthy-ticketing-staging` | `kenworthy-ticketing-build` |
| Env file | `.env.staging` | `.env.production` |

`.env.staging` and `.env.production` are deliberately committed — see the note
in `.gitignore` for why. Never put a service-role key or Square token in them;
server-side secrets go in `supabase secrets set`.

**Staging talks to no live vendor.** Square has a real sandbox there. Mailchimp,
LGL and Twilio have no sandbox, and staging used to hold production's keys for
all three, so a test subscribe or donation wrote a real contact and donor record.
Their keys were **removed from staging on 7 Oct 2026**. Each integration now
reports "not configured" and the sale, gift or delivery carries on without it.
Don't put production's keys back on staging to test a sync; give staging its own
vendor account instead (see `docs/RUNBOOK-secret-rotation.md`). Resend still
sends real email from staging.

## Build and run

```bash
npm run dev -- --mode staging     # bare `npm run dev` renders a blank page
npm run build:staging
npm run build:production
```

There is no `.env` for development mode, only `.env.staging` and
`.env.production`. Bare `npm run dev` and bare `npm run build` therefore build
with an empty Supabase URL and fail at runtime rather than at build time.
**Always pass the mode.**

## Checks before you ship

```bash
npx tsc -p tsconfig.app.json --noEmit   # NOT bare `tsc --noEmit`
npm run check:worker                    # the Cloudflare Worker in worker/ (no DOM)
npx vitest run                          # src/ and worker/ tests
deno check supabase/functions/**/*.ts    # build/vitest never touch these
deno test --allow-env --allow-read supabase/functions
sh supabase/tests/pricing_rpc/run.sh   # needs Docker. The pricing function, against Square's own totals
sh supabase/tests/boot/run.sh          # needs Docker. Bundles and boots every function as deploy would
supabase db query --linked -f supabase/tests/anon_surface/surface.sql   # read-only; what anon can reach. 0 rows
supabase db query --linked -f supabase/tests/report_bucket/check.sql   # read-only; SQL report rules vs the shared cases. 0 rows
```

Bare `tsc --noEmit` **checks nothing**: `tsconfig.json` is solution-style with
`"files": []` and only project references, so it type-checks zero files and
exits 0. It looks like a passing check and is not one.

`npm run build` and `vitest` cover `src/` only. Edge functions are never
compiled by either, so a broken function ships green.

`.github/workflows/checks.yml` runs every check above except the four that
need Docker or a linked project, on each PR and push to main. Before it existed
(Oct 2026) the only PR check was Cloudflare's build, and tsc, check:worker,
vitest and deno check had all gone red on main unnoticed. `wrangler` is pinned
in `devDependencies` because `check:worker` compares against the generator's
output: an unpinned `npx wrangler` broke it with a new release and no repo change.

## Deploying

**Merging to main does not deploy.** Cloudflare Workers Builds runs on every
PR and reports pass, but it does not ship. Only `npx wrangler deploy` puts code
in front of patrons. A merged PR is not a shipped PR.

`wrangler deploy` ships the Worker script in `worker/` together with the
assets. That Worker rewrites `<head>` per route for crawlers and share
previews and serves `/sitemap.xml`; `run_worker_first` in `wrangler.jsonc` is
what lets it see documents at all. See `docs/briefs/BRIEF-seo-crawlability.md`.

Before deploying, in this order:

1. `npx wrangler deployments list --name kenworthy-ticketing-build` — record the
   current Version ID. That is your rollback.
2. Check whether production is *ahead* of main. Other sessions deploy from
   uncommitted trees, and a deploy from main would silently revert their work.
3. A content hash mismatch is often a false alarm — Vite chunk hashes can differ
   with identical code because chunks reference each other's hashes. **Diff the
   content**, don't trust the hash.
4. Build with `build:production`, confirm the change is actually in the output,
   and confirm the bundle carries the production Supabase ref.
5. Deploy, then verify against the live URL — not against the upload log.

A service worker serves the cached app shell, so a browser may show the old
bundle after a correct deploy. Check the origin with `curl` before concluding
the deploy failed.

## The iOS app

`ios/` is a Capacitor shell around the production build (`org.kenworthy.tickets`).
Build it with `npm run ios:prep`, never by hand; see `docs/RUNBOOK-ios-app.md`.

- **A website deploy does not update the app.** Its web code is in the binary;
  only a new TestFlight/App Store build changes it.
- **Its origin is `capacitor://localhost`, and that is forced.** Square's Web
  Payments SDK refuses any page that is not `https:` or a `*localhost` host, so
  any other hostname leaves online checkout with no card form. The production
  Turnstile widget must list `localhost` for the same reason. Never build a
  shareable link from `window.location.origin`; use `appBaseUrl()`
  (`src/lib/site.ts`). YouTube refuses embeds there; `canEmbed()`.
  See `docs/FINDINGS-ios-webview-origin.md`.

## Working in this repo

**The main checkout is shared between concurrent sessions.** The branch can
change under you mid-task, and it is routinely far behind `origin/main` — it was
118 commits behind while carrying "modified" files whose content was already on
main.

- Work in your own `git worktree`, branched from `origin/main` after a fetch.
- Never `git add -A`. Stage the files you touched, by name.
- A new worktree needs `supabase/.temp/` copied in (it is gitignored, and the CLI
  is unlinked without it). **Do not copy `.env.staging` / `.env.production`** —
  they are tracked, so the worktree already has the current ones, and the main
  checkout's copies are usually older. Copying them over once silently dropped the
  Turnstile site key from a branch.
- A worktree has no `node_modules`. Run `npm ci`; then pass
  `--node-modules-dir=none` to `deno check` / `deno test`, or Deno tries to resolve
  `npm:` imports from that folder and fails.
- Never commit a `bun.lock`, `pnpm-lock.yaml` or `yarn.lock`. A stale `bun.lock`
  once took the Cloudflare build off npm and made the PR checks fail on every
  PR, which made a red check stop meaning anything.
- Count check runs on a PR. **Zero checks also reads as `MERGEABLE` / `CLEAN`.**

## Database

- **Blocked writes look like successes.** RLS denials return 204 with no error.
  Any admin write must `.select()` and assert the returned row count.
- **PostgREST silently caps selects at 1000 rows.** No error, no warning. Page
  with `src/lib/fetchAllRows.ts`. This has produced "not linked to X" bugs that
  were really an intact FK the picker never loaded — check the display path
  before auditing data integrity.
- **RLS hides rows from the anon key.** It shows roughly 34 of ~1,789 showings.
  Size any bulk data work from a privileged connection, not from what you can see.
- **Migration filenames collide.** Round-hour timestamps from parallel sessions
  produce the same version prefix, and `db push` then no-ops with no error. Use a
  precise timestamp and verify the migration actually applied.
- `db push` fails when another session's unmerged-but-applied migration is on the
  database. Add the missing file locally; never `migration repair --status reverted`.
- Test a risky migration in a throwaway `postgres:15` container first. Create the
  `anon`, `authenticated` and `service_role` roles before running it.
- **A harness only proves the branches it takes.** The pricing function shipped
  with 63 green checks and broke every single-price showing in production for
  two minutes (22 Sep 2026): every test showing had tiers. Before a migration
  touches a code path production uses, run the harness against the shapes
  production actually has — most showings here have no tiers — and, for a SQL
  function, call it once against production data (read-only) before deploying
  the code that depends on it.

## Square

**Square writes replace, they do not merge.** A push built from our columns
deletes every field we did not send. This wiped catalog descriptions and images
on 14 Aug 2026, and the damage was invisible in both UIs — timestamps were the
only evidence. Read-modify-write only, and prefer create-only.

**Square taxes the order, not the line, and rounds half-to-even.** Tax is 6% of
the summed taxable lines, once; line shape changes nothing. Pricing lives in one
place, the SQL function `price_ticket_order` (with `round_half_even_div` /
`order_tax_cents`), and every paid row is written by `create_ticket_order`, which
calls it. `_shared/order_math.ts` keeps only Square's rounding, to predict
Square's total before a charge. `_shared/pricing_vectors.json` pins both to totals
Square's sandbox returned (`supabase/tests/pricing_rpc`). The old order-level
triggers (`enforce_ticket_order_tax`, PT422, and its successor) are **gone**,
dropped in `20260922162659`, so a row the service role inserts directly is
checked by nothing but the `enforce_ticket_pricing` row trigger.
Never compute tax as `Math.round(price * 0.06)` per item: it agrees with Square
only at multiples of 50¢, and a Square order that disagrees with the charge by a
cent is abandoned to a bare payment. An order-scoped Square discount also
discounts donations — scope discounts to ticket lines. See
`docs/FINDINGS-square-order-arithmetic.md`.

**Most tickets are sold in Square, not on this platform.** The box office uses
Square's own register app (order source blank or "Point of Sale"), not
`/admin/pos`. Square Online and dashboard payment links also sell our showings'
variations. `square-link-sync` imports all of them into `tickets` every 5
minutes (`payment_method` `square_pos` / `square_online` / `square_link`), and
those rows bypass the capacity, tier-limit and past-showing triggers because the
sale already happened. Before 4 Dec 2026 none of that was counted, so every
sold figure was website-only. Our own orders carry source "Kenworthy Website".
A register refund is a separate return order; the original is untouched. See
`docs/briefs/BRIEF-square-sales-import.md`.

A 2xx is not proof of a write. Verify against the Square dashboard or a
re-read, not against the response code.

The catalog has version history: `catalog_version=<epoch ms>` reads it as of any
instant. The Aug 14 damage was recoverable the whole time, four days after a note
recorded it as unrecoverable. See `docs/SQUARE-TRANSACTION-CONVENTIONS.md` and
`docs/INCIDENT-2026-08-14-square-catalog.md`.

## Design constraints

- **Root font size is `112.5%` (18px)**, set once in `src/index.css`. The patron
  base skews older. Tailwind's type *and spacing* scales are both rem-based, so
  this scales the whole UI, not just text.
- **Never size text in `px`.** It blocks browser zoom and OS large-text. There
  are currently zero px font sizes in the app; keep it that way.
- **Never fade `muted-foreground` for text.** The old rule here said "`/60` and
  below fails" — `/70` fails too, at 4.50:1 by calculation and 4.45:1 as axe
  measures it, and it shipped in the footer of every page on the strength of
  that sentence. Computed against `#0f0f0f`: `/50` 2.88, `/60` 3.62, `/70`
  4.50, `/75` 5.02. The solid token is 8.13:1. Use the solid token.
- **The palette's one trap is red.** `--destructive` used to be a deep
  `0 72% 51%`, which failed AA in both directions at once — 3.74:1 as text on a
  card, 4.44:1 for the cream that sat on it as a fill — so every error message
  in the app was the hardest thing on the page to read. It is a light fill with
  off-black text now, like `--primary`, `--accent` and `--success`. If you
  darken it again, check both directions.
- **Everything animated must respect `prefers-reduced-motion`.** There is a
  global block in `src/index.css`; do not animate around it. `animate-spin` is
  the one deliberate exception, slowed rather than frozen, because a frozen
  spinner reads as a hung payment.
- **Public pages are audited and stay at zero.** `scripts/a11y-audit.mjs` and
  `scripts/a11y-flows.mjs` reproduce it; `docs/accessibility-audit.md` carries
  the numbers. Contrast is checked by calculation, not by eye. **Restart the
  dev server before a before/after run** — it serves stale JSX modules to a
  fresh browser and will report applied fixes as broken.
- **Expand/collapse arrows point right when collapsed and down when expanded.**
  Use `DisclosureChevron` (`src/components/ui/disclosure-chevron.tsx`). Several
  sections used to point down when closed and flip up when open, which read
  backwards (Tom, 16 Dec 2026). `disclosure-chevron.test.ts` fails on a
  state-driven `rotate-180` or a stray `ChevronUp`. Menus, selects and pagers
  are not disclosures and keep their own arrows.
- Brand fonts: Anton for display headings, Fraunces for body.

## Documentation

- `docs/briefs/` — one file per unit of work. Every brief carries frontmatter;
  see `docs/briefs/.frontmatter-schema.md`.
- `docs/TASKS.md` — **generated** by `scripts/generate-tasks.mjs` from that
  frontmatter. Do not hand-edit it; your edit will be overwritten. Hand-maintained
  status lists on this project have drifted every time.
- `FINDINGS-*.md` / `*-OUTCOME.md` — what an investigation established. Write one
  when a session produced understanding that a reader could not reconstruct from
  the diff alone.

When you finish a brief, update its frontmatter `status` and `shipped_by`, then
re-run the generator. A brief that shipped but still reads open is worse than no
brief — it sent a later session to re-implement finished work more than once.
