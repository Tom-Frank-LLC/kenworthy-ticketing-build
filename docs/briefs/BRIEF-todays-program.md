---
brief: todays-program
title: Today's Program — staff upload a visiting show's program; patrons read it at /program by QR code
status: shipped
track: feature
date: 2026-12-09
shipped_in: ["#479"]
shipped_at: 2026-12-09
verified: true
---

# Today's Program

## Ask (Tom, 9 Dec 2026)

When an opera or touring show comes in, staff need somewhere in the back end to
upload its program, so patrons can scan a QR code in the theatre and read it on
their phone and nobody has to print anything. Call the page "Today's Program".
It must not be reachable through site navigation, only by its URL. The file may
be a multi-page PDF, a single-page PDF, or an image.

Tom's choices when asked:

- **Who uploads:** staff and admins, so it lives under /staff and not the
  admin-only dashboard.
- **Which program shows:** one fixed URL, and staff choose which program is live.
  One QR code serves every show. Earlier uploads stay listed so a returning
  show can be put back up.
- **URL:** `/program`. The page heading reads "Today's Program".

## What was built

- **`/staff/program`** (a card on the /staff home):
  - Upload one PDF, or one or more images; several images go in file-name order.
  - The title is filled in from the file name.
  - "Put it live as soon as it's uploaded" is ticked by default.
  - Shows what is live now, with "Take down".
  - Lists every program with Preview, Make live and Delete.
  - Shows the QR code and the link, with "Print QR sign" (a full-page printable
    sign) and "Copy link".
- **`/program`** (public):
  - Shows the live program as page images stacked top to bottom, with a PDF
    download link when the upload was a PDF.
  - With nothing live, it says "There's no program posted right now" and links
    to the calendar.
  - `?preview=<id>` shows a program that isn't live, to staff only; anyone else
    gets the live one.
- **Unlisted:**
  - No link to /program anywhere on the site.
  - The client sets `noindex`, and so does the Worker (a new `noindex` flag on
    `StaticMeta`), so a shared link still previews as "Today's Program — Kenworthy".
  - Left out of the sitemap.
  - Deliberately *not* in robots.txt: a disallowed page is never crawled, so its
    noindex would never be read. This is the same reasoning as /dvds.

## Design decisions

- **Pages are images, rendered in the uploader's browser.**
  - This is the festival's pdf.js renderer (`src/lib/pdfPages.ts`), reused with
    a 1600 px width and quality 0.85, because a phone in a seat should scroll,
    not open a PDF viewer.
  - Each page's width and height are stored, so the column doesn't jump while
    images load. Only page 1 loads eagerly.
  - Uploaded images are downscaled to 1600 px JPEG, honouring EXIF rotation; a
    phone photo is 4–12 MB otherwise.
  - The PDF is kept for download, for zooming into text and for screen readers.
- **One live program, enforced in the database.**
  - A partial unique index allows only one live row.
  - `set_live_program(uuid | null)` clears the old program and sets the new one
    in one transaction.
- **Staff write, anon reads only the live row.**
  - Writes are gated on `has_role(_, 'staff')`, which already admits admin and
    superadmin.
  - Anon gets column grants that exclude `uploaded_by`.
  - The bucket `show-programs` is public and unlisted: it accepts only PDF, JPEG,
    PNG and WebP, up to 50 MB, and has no anon storage policy (20261006225936).
- **The printed sign uses `SITE_URL`, not the tab's origin**, so a laminated
  sign always carries kenworthy.org whichever host staff opened the screen on.
- **Upload order is render → upload → insert → go live.** A failure at any step
  leaves the live program unchanged and removes any files already uploaded.

## Verification

- `tsc -p tsconfig.app.json`, `check:worker` and vitest (1489 tests) pass.
- New tests: `src/lib/showProgram.test.ts` and `worker/routes.test.ts`.
- `supabase/tests/anon_surface`:
  - surface.sql reports no violations; show_programs has been added to the
    column allowlist.
  - behaviour.sql has 17 new role-switched cases, all passing:
    - Anon sees only the live row, and uploaded_by is refused.
    - A buyer can't insert, set live or upload.
    - Staff can insert, swap the live program, take it down and upload.
    - A second live row is refused (23505), a missing id is refused (P0002), and
      an empty `pages` is refused.
  - A pre-existing, unrelated failure remains: L17 "exactly the 15 rendered
    columns" gets 19. `get_rental_request_by_token` gained columns in #387/#435.
- Staging (migration pushed, Worker `d89bcb73`, rollback `c6394c75`):
  - A 3-page PDF uploaded and went live. /program showed 3 pages, 0 broken, with
    alt text "page n of 3" and `noindex`.
  - A single image was uploaded without going live. Anon REST returned only the
    live row. "Make live" switched the live program.
  - Deleting both removed their rows and storage objects (0 and 0).
  - The QR sign rendered correctly.
  - The Worker head carries the title and `noindex`, and /program is not in the
    sitemap.

- Production (9 Dec 2026):
  - Migration `20261209083945_show_programs` pushed, and surface.sql returns 0 rows.
  - Worker `bafa99af`, with rollback `859411f4`.
  - The live head carries the title and `noindex`, the sitemap has no /program
    entry, and anon REST returns `[]` with status 200.
  - Nothing was uploaded on production: the first real upload is the staff's.

## Not done / follow-ups

- Text inside the page images is not readable by a screen reader; the PDF
  download is the accessible route. An image-only upload has no text alternative
  beyond its title.
- An iPhone HEIC photo is refused with a message ("export it as JPEG first").
  Safari's picker usually converts to JPEG on its own.
