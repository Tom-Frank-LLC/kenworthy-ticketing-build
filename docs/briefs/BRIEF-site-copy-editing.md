---
brief: site-copy-editing
title: Site copy — admins edit the headings and text of every public page, on the page or from Admin › Pages
status: built
track: feature
date: 2026-12-10
verified: false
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
- **Pages: 15 entries, 157 fields.**

  | Page | Fields |
  |---|---|
  | Home | 14 |
  | Calendar | 4 |
  | About | 13 |
  | Volunteer | 9 |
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
- **Sentences with a variable inside**, e.g. "No showings match “…”", or
  "Get in touch with our Volunteer Coordinator, {name}, and…".
- **Shared content** that lives in shared files:
  - The About board roster: a list, which needs its own add/remove editor.
  - `lib/volunteering.ts`: the duty bullets and the coordinator, shown on both
    Volunteer and Hiring.
  - The `LegalDoc` contact block, shared with Privacy and Terms.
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

## Follow-ups

- The volunteer duties and coordinator, and the About board roster, if admins
  should edit them. Each needs a small dedicated editor, or the shared
  constants moved into one page's copy.
- Legal pages (Terms, Privacy) were out of scope by choice.
