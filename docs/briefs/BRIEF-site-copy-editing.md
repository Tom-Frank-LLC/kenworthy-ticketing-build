---
brief: site-copy-editing
title: Site copy — admins edit the headings and text of every public page, on the page or from Admin › Pages
status: shipped
track: feature
date: 2026-12-10
shipped_in: ["#484"]
shipped_at: 2026-12-10
verified: true
---

# Site copy editing

## Ask (Tom, 10 Dec 2026)

Admins should be able to edit all the copy on the site (headers, sub-headers,
body text) from the back end. Some pages already had editable content; add the
rest (Calendar, Home, and so on).

Tom's choices when asked:

- **How:** both. In place on the page, with the "Edit page" button Donate
  already uses, and as a page-by-page list in Admin › Pages.
- **Which pages:** the public pages. Not legal pages, not checkout, account
  screens, header, footer or form labels.
- **Who:** admins only (admin and superadmin), not staff.

## What was built

- **`site_copy` table** (`20261210220358`):
  - One row per edited field: `(page, key) → value`.
  - Anyone reads `page, key, value`. Only `has_role(_, 'admin')` writes, which
    admits superadmin and requires two-step sign-in.
  - `updated_by` and `updated_at` are stamped by a trigger, and anon cannot
    read them.
  - The legacy default grants are revoked first; anon would otherwise hold
    TRUNCATE.
- **Registry** (`src/content/copy/<page>.ts`, listed in `index.ts`):
  - Each page declares its fields once: label, kind, and original wording.
  - `text` is one line or paragraph of plain text. `html` is formatted text,
    rendered through RichText, which sanitises with DOMPurify.
  - A page shows the originals with the stored rows laid over them. The table
    holds only changes, a page never goes blank if it can't be read, "Restore
    original" deletes the row, and saving a field back to its original deletes
    its row too.
  - `required: true` marks fields whose emptiness would break the page (an
    About goal bullet, the Sponsors quote, the festival pass note, and festival
    headings that `aria-labelledby` points at). Saving those empty is refused.
- **On the page:**
  - `<SiteCopyPage page={…}>` wraps a page; `<Copy k as className>` and
    `<CopyRich k>` replace each piece of copy.
  - Admins get the same floating Edit page / Save / Cancel bar as Donate
    (`EditPageBar`, `usePageEditing`).
  - While editing, links don't navigate, so clicking into a heading inside a
    link doesn't leave the page.
- **Admin › Pages › Site copy:**
  - Pick a page and every field is listed: one-line boxes for short text,
    growing boxes for paragraphs, the rich-text editor for formatted blocks.
  - Edited fields show an "Edited" badge, and each changed field has "Restore
    original".
  - One Save per page, an "Open page" link, and the same save function as the
    on-page editor.
- **Lists and shared copy** (Tom: "make those small editors too … fully
  editable for admins for now"):
  - A `list` kind: entries admins add, remove and reorder, each with fixed
    columns. Stored as JSON and edited with `ListEditor`, in place on the page
    (`<CopyList>`) and in the admin tab. Required lists refuse an entry with an
    empty box.
  - The About **goals** (were four fixed fields) and **board roster** (was a
    constant in About.tsx) are lists.
  - A **shared copy page**, `volunteering`, holds the duties (a list) and the
    coordinator's name, title, email and phone. It used to be
    `lib/volunteering.ts`, now deleted.
    - Volunteer and Hiring pass it to `<SiteCopyPage shared={…}>`, and fields
      name it with `from`. Either page's Edit page edits it, and one Save
      writes both entries, after checking both.
    - The email and phone buttons and Hiring's "Apply by email" take their
      addresses from it. The `tel:` link is worked out from the number as
      written (`telHref`).
  - **Placeholders:** a text field can declare `tokens`. The Volunteer sign-up
    sentence is "…Coordinator, {name}, and…" and the page fills in the
    coordinator's name. The editors show the placeholder and ask that it be
    kept.
- **Pages: 16 entries, 163 fields.**

  | Page | Fields |
  |---|---|
  | Home | 14 |
  | Calendar | 4 |
  | About | 11 (goals and board are lists) |
  | Volunteer | 10 |
  | Volunteering, shared by Volunteer and Hiring | 5 (duties list and coordinator) |
  | Sponsors | 9 |
  | Rentals | 39 |
  | Rental request and Backstage enquiry forms | 11 (one component, two modes) |
  | Concessions | 6 |
  | Film Passes | 4 |
  | Silent Film Festival | 9 |
  | History | 4 |
  | Hiring | 12 |
  | Accessibility | 12 |
  | DVDs | 4 |
  | Today's Program | 5 |
  | 404 | 2 |

  Donate, Press and Backstage keep their own tables and editors.

## What stays in code, deliberately

- **Database data:** listings, menus, prices, rates, passes, milestones,
  tickets, job postings, DVDs, the festival's own `festivals` and
  `festival_years` rows.
- **UI text:** button and control labels, form labels and placeholders,
  validation and error messages, loading notes, aria-labels and alt text.
- **SEO:** titles and descriptions. The Concessions blurb is also its meta
  description, so an edited blurb won't change search results.
- **Sentences with a value from data inside**, e.g. "No showings match
  “…”". The placeholder mechanism now exists if any of these should become
  editable.
- **Shared content** that lives in shared files:
  - The `LegalDoc` contact block, shared with Privacy and Terms, which are out
    of scope.
  - FilmArchiveTable's "Every film, {years}" heading, shared with the admin
    Archive tab.
- **Accessibility:** the kicker, title and date reach LegalDoc as strings, so
  they're edited from the admin list, not in place. The `/silent-film-festival`
  link inside its text is now a plain link, so clicking it reloads the page.
- **Rentals:** the marquee dialog's "$150" is copy, not tied to
  `MARQUEE_RATE`, as before.

## Verification

- `tsc -p tsconfig.app.json`, `check:worker` and vitest (136 files, 1520
  tests) pass.
- New tests:
  - `src/lib/siteCopy.test.ts`: merge, change rules, required fields.
  - `src/content/copy/registry.test.ts`: ids and keys fit the CHECKs, and
    every literal `k="…"` in the source exists.
  - `Program.test.tsx`, `Accessibility.test.tsx`, `CalendarHero.test.tsx`.
- anon_surface:
  - surface.sql reports no violations, locally and on staging; `site_copy`'s
    three public columns are in `column_allow`.
  - Eight new behaviour cases pass in both models:
    - Anon reads, but cannot see `updated_by` or write.
    - Buyers and staff are refused.
    - Admin writes, stamped with who; superadmin upserts.
    - A malformed page id is refused.
  - The pre-existing L17 failure is unrelated.
- **The wording is unchanged.**
  - Every field's original was checked against the live production pages,
    which still run the old hand-written code. All always-visible copy
    matched, except three home-page apostrophes I had typed curly where the
    site uses straight ones; those are fixed.
  - Fields that only show in some states (empty lists, after-submit messages,
    the festival season, booked-hour notes, the marquee dialog) were checked
    against the original source on main instead.
  - Staging then showed every always-visible field.
- **Looks unchanged:** Accessibility on production and staging, side by side,
  is identical (bold, links, accent bullets).
- **Editing on staging** (Worker `9b46803f`, rollback `4d1491c6`):
  - On /about as superadmin: Edit page, change the eyebrow, Save.
  - After a reload the edit showed, and anon REST returned that one row.
  - Admin › Pages › Site copy › About showed the field as Edited; Restore
    original and Save left 0 rows.

### Lists and shared copy (second pass, staging Worker `9c2d2239`)

- Tests:
  - vitest: 1529 pass.
  - New model tests: lists parse, stable order, the required-entry check,
    placeholders, the shared-page round trip, and `telHref`.
  - The registry test checks list defaults round-trip and that declared
    placeholders appear in their defaults.
- Rendering:
  - About shows the 12 board members and 4 goals as before.
  - Volunteer shows the duties, "Jordan Goins — Volunteer Coordinator" and the
    sign-up sentence with the name filled in.
  - `tel:+12088824127` is identical to the old hard-coded link.
- Editing on About:
  - Edit page → "Add entry" with only a name → Save was refused: "“Board
    members”, entry 13: fill in every box, or remove the entry."
  - With the title added, moved up one, and saved, it showed 12th of 13 after
    a reload.
- Editing on Volunteer:
  - Every shared field was editable in place.
  - Changing the phone to 208-555-0100 and saving updated both the button and
    its link (`tel:+12085550100`).
  - The unsaved-changes warning fired when navigating mid-save.
- Restoring:
  - Admin › Pages › Site copy listed "Volunteering (shown on Volunteer and
    Hiring)" with the list editor.
  - Restore original on the phone and on the board, then Save, left 0 rows on
    staging.
- Not checked: Hiring renders the same shared fields with the same components,
  but it is switched off on staging (it redirects to /volunteer), so it was
  not viewed.

### Production (10 Dec 2026)

- Migration `20261210220358_site_copy` pushed. The table is empty, both
  policies and the stamp trigger are present, and surface.sql returns 0 rows.
- Worker `a9438e7b`, with rollback `2198c718`.
- Live checks:
  - Home, About (board and goals), Volunteer (duties, sign-up sentence with the
    name filled in, `tel:+12088824127` and the mailto unchanged), Rentals and
    Accessibility all render their copy.
  - "Edit page" shows for an admin.
  - Admin › Pages › Site copy lists the Home page's 14 fields.
  - Anon REST on `site_copy` returns `[]` with status 200.
- No edit was saved on production.

## Follow-ups

- In edit mode, "name — title" on Volunteer and Hiring shows as two stacked
  boxes, because each editor fills the line. Cosmetic, and only while editing.
- Legal pages (Terms, Privacy) were out of scope by choice.

## Later

- 16 Dec 2026: Admin › Pages › Site copy was removed at Tom's request. Words
  not on screen are now edited from the page's own "Also on this page" panel,
  and page photos joined site copy. See `BRIEF-page-images-and-chevrons.md`.
