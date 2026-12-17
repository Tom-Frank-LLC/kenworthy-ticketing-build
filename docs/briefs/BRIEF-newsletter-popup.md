---
brief: newsletter-popup
title: Newsletters — admins upload a newsletter; the home page offers it once in a popup with "Don't show this again"
status: shipped
track: feature
date: 2026-12-17
shipped_in: ["#495"]
shipped_at: 2026-12-17
verified: true
---

# Newsletter popup

## Ask (Tom, 17 Dec 2026)

When visitors arrive at the site, show the theatre's end-of-year newsletter (the
2026 "100 Year Anniversary Letter", six letter-size pages made in Canva) in a
popup. Include a "Don't show this again" checkbox so people don't have to close
it on every visit.

Tom's choices:

- **Format:** a PDF, which keeps the text as real text, rather than the WebP
  page exports.
- **Popup content:** page 1 plus "Read the letter", which opens all pages with
  the PDF beside them. Closing without the tick shows it again on the next
  visit, not on the next page load.
- **Admin:** a new **Newsletters** tab under Admin › Site, between Pages and
  Notifications, with an on/off switch and an optional end date.
- **Where:** the home page only. A visitor who goes straight to a showing to buy
  tickets shouldn't have it put in front of checkout.

## What was built

- **Admin › Site › Newsletters** (`src/components/admin/NewslettersTab.tsx`,
  admin only):
  - Upload a PDF, or images of the pages. The title is filled in from the file
    name. "Put it live as soon as it's uploaded" is ticked by default.
  - **Live now** shows Preview popup (the real dialog, which doesn't touch the
    admin's own "don't show" memory), View page and Take down.
  - Popup controls: "Offer it in a popup on the home page" and "Last day of the
    popup (optional)", with a Save button. A status line states exactly what
    visitors get.
  - **All newsletters** has Preview, Make live and Delete. Earlier letters stay
    listed.
- **Home page popup** (`src/components/home/NewsletterPopup.tsx`):
  - Shows the eyebrow "From the Kenworthy", the title, "Our letter to the
    community, N pages", and page 1 cropped from the top to fit the screen.
  - Then "Don't show this again", Read the letter, and Close.
  - It renders nothing until the row loads, so the home page never waits on it.
- **`/newsletter`** (`src/pages/Newsletter.tsx`):
  - The pages stacked as images, as /program does, with a PDF link labelled "for
    printing and screen readers".
  - `?preview=<id>` shows a newsletter that isn't live, to admins only.
  - With nothing live, it says so and links to the calendar.
  - The page is `noindex`, both client-side and in the Worker head
    (`worker/routes.ts`), because it is empty between letters.

### Revision: popup wording (Tom, 17 Dec 2026)

- **Before:** the popup opened with an eyebrow ("From the Kenworthy"), the
  title and "Our letter to the community, 6 pages".
- **Now:** Tom asked for just "Our End of Year letter", editable, and a way to
  edit the title after upload.
- **The popup has one heading and nothing else above the picture.**
  - The heading is the newsletter's own `popup_heading`, falling back to the
    title when blank.
  - The button label is `read_label` (default "Read the letter").
  - Both come from migration `20261217192526`.
- **Every newsletter has Edit (title, popup heading, popup button).** The live
  one also has "Edit wording" in Live now. The upload form asks for the popup
  heading too.
- **The wording is stored per newsletter, not site-wide**, because the next one
  may not be an end-of-year letter.
- **"Don't show this again" and "Close" are fixed controls,** not wording.
- **The heading is in Anton, which the site shows in capitals.** So it reads
  "OUR END OF YEAR LETTER", like every display heading.

### Revision 2: every word editable (Tom, 17 Dec 2026)

Tom asked to bring back the popup's small heading and the line under it, as
editable text, and asked where the rest of /newsletter's words are edited.

- **Popup lines, per newsletter** (migration `20261217194745`):
  - `popup_eyebrow` defaults to "From the Kenworthy".
  - `popup_description` defaults to "Our letter to the community, {pages}
    pages."; `{pages}` is filled in when shown.
  - Emptying either one hides that line.
  - Admin › Newsletters › **Edit** now holds the title and all four popup lines,
    top to bottom, with "Put the original back".
- **The /newsletter page's own words are site copy**
  (`src/content/copy/newsletter.ts`), edited on the page with **Edit page**:
  - the small heading and the line under the title (with `{pages}`);
  - the PDF button;
  - the empty, error and loading messages, and the calendar button.
- **The page's title is the newsletter's own**, edited under Edit in admin, not
  site copy.

## Design decisions

- **Same storage shape as Today's Program.**
  - The PDF is rendered to page images (1600 px JPEG) in the uploader's browser;
    the PDF is kept for download.
  - One row is live at a time, enforced by a partial unique index, and
    `set_live_newsletter()` swaps the live row in one transaction.
  - The render-and-upload step is now shared, in `src/lib/pagedUpload.ts`, and
    `/staff/program` uses it too (a straight extraction, with no change to its
    behaviour).
- **Admin, not staff, writes.**
  - Policies use `has_role(_, 'admin')`, which matches the site-copy and
    site-images rules.
  - The bucket `newsletters` is public, holds PDF and images only, has a 50 MB
    limit, and allows admin-only INSERT, DELETE and SELECT.
- **The popup is separate from live.**
  - `is_live` controls /newsletter. `popup` and `popup_until` control the home
    page.
  - When the end date passes, the popup stops and the letter stays readable at
    its address.
  - `popup_until` is inclusive, in the theatre's time zone (`venueDayKey`), so
    "until 31 Jan" lasts through the evening of the 31st in Moscow.
- **Visitor memory lives in the visitor's browser, and nothing about a visitor
  is stored.**
  - "Don't show this again" stores the newsletter's id in localStorage, so next
    year's letter (a new id) is offered once more.
  - Any close stores the id in sessionStorage, so it doesn't reappear on every
    return to the home page in the same visit.
  - If storage is blocked, reads fall back to "not dismissed": at worst it asks
    again.
- **Accessibility.**
  - Text inside the page images isn't readable by a screen reader, so the PDF
    (whose text is real) is the accessible route, and the link says so.
  - The popup's page-1 image is decorative (`alt=""`, and the wrapping link is
    `aria-hidden` and out of the tab order). The title, description and buttons
    carry the meaning.
  - On /newsletter, each page has "Title, page n of N".

## Verification (staging, 17 Dec 2026)

- **Checks:**
  - `tsc -p tsconfig.app.json`, `check:worker` and vitest (1556 tests) pass.
  - New tests: `src/lib/newsletter.test.ts`, covering the due rule, the
    end-of-day time zone, dismissal per id and the once-per-visit rule. The
    `worker/routes.test.ts` sitemap guard now covers `/newsletter`.
- **`supabase/tests/anon_surface`:**
  - surface.sql has `newsletters` added to the column allowlist.
  - 19 new role-switched cases pass:
    - Anon sees only the live row and is refused `uploaded_by`.
    - Staff and buyers can't insert, update, set live or upload.
    - Admins can do all of those.
    - A second live row is refused (23505), and empty `pages` is refused.
  - The only failure is the pre-existing, unrelated L55
    (`get_rental_request_by_token` returns 19 columns where the test expects 15).
- **Migrations `20261217182218_newsletters`, `20261217192526_newsletter_popup_wording` and `20261217194745_newsletter_popup_lines`** were pushed to staging, and
  surface.sql against staging returns 0 rows.
- **In the browser** (dev server `--mode staging`, as superadmin):
  - The real 16 MB Canva PDF uploaded and went live in 16 s, giving 6 pages
    (page 1 is 690 KB).
  - On the home page, the popup appeared. Close hid it, and a reload in the same
    visit didn't show it.
  - A new visit showed it again. Ticking the box and pressing Escape dismissed
    it, and a new visit after that didn't show it.
  - "Read the letter" opened /newsletter with 6 pages, alt text and the PDF link
    (200, application/pdf).
  - At 375 px wide, the whole dialog fits on screen with the buttons in reach.
  - Saving an end date of 31 Jan 2027 showed "The popup shows through January
    31, 2027, then stops on its own." Preview popup opens the dialog and leaves
    the admin's dismissal unset.

## Production (17 Dec 2026)

- **Code:** #495 merged as `904c80e`.
- **Migrations:** `20261217182218`, `20261217192526` and `20261217194745` were
  pushed, and surface.sql returns 0 rows.
- **Worker:** `646b80dc`; rollback `c6f30338`. The rollback has no Newsletters
  tab or popup. The tables can stay, because nothing older reads them.
- **The 2026 letter:**
  - Uploaded through the prod admin screen as "100 Year Anniversary Letter":
    6 pages, plus the PDF (16,195,974 bytes, 200).
  - Uploaded *not* live. Tom's staging wording was then copied over (small
    heading "KPAC", heading "Year in review", line "{pages} pages total") with
    **popup off**, as Tom asked. It was then put live with "Make live".
  - `popup_until` was not copied: staging's 31 Jan was a test value.
- **Verified live:**
  - Anon REST returns the one live row with `popup: false`.
  - The home page with cleared storage shows no popup.
  - /newsletter shows the title and 6 pages, the PDF link, and the page's
    original wording (no site-copy edits existed on staging to copy).
- **To turn the popup on:** Admin › Site › Newsletters › tick "Offer it in a
  popup on the home page" › Save.

## Not done / follow-ups

- The PDF is 16 MB as Canva exported it. The popup and page don't load it (only
  the download link does), but a smaller export from Canva ("compress" or
  standard quality) would be kinder to phones that download it.
- Nothing on the site links to /newsletter apart from the popup. A footer link
  would be a small addition if wanted.
