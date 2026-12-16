---
brief: page-images-and-chevrons
title: Page photos swappable from Edit page; Site copy admin tab removed; one rule for expand/collapse arrows
status: shipped
track: feature
date: 2026-12-16
shipped_in: ["#489", "#491", "#493"]
shipped_at: 2026-12-16
verified: true
---

# Page photos, on-page-only copy editing, and disclosure arrows

## Ask (Tom, 16 Dec 2026)

1. Remove the site copy editor from Admin › Pages for now, and keep editing on
   each page's "Edit page" button.
2. Add photos to "Edit page", so staff can swap a page's images (headers and
   so on).
3. Chevrons point up when expanded and down when collapsed, which is
   confusing. As a rule, they should point right when collapsed and down when
   expanded.

## What was built

### 1. Admin › Pages › Site copy removed

- `SiteCopyTab.tsx` is deleted, and its tab, its lazy import and the `copy`
  sub-tab id are gone. An old `?page=copy` link lands on Pages like any
  unknown sub-tab.
- **Nothing became uneditable.** The tab was the only way to reach:
  - words that show only in some states (after a form is sent, empty lists,
    the festival season, the marquee dialog);
  - words that show only at other screen sizes;
  - words that aren't visible text (Accessibility's kicker, title and date,
    which `LegalDoc` takes as strings).
- `SiteCopyPage` now lists those under the page while editing, in an **Also
  on this page** panel, with the same editors the tab had (`FieldEditor`,
  lifted from it). They save with the rest of the page.
- "On screen" is read from the DOM. Each in-place editor carries
  `data-copy-key`, and one with no client rects (display:none on it or an
  ancestor) counts as off screen. The check re-runs on DOM mutations and on
  resize.

### 2. Page photos

- **Storage:** the `image` copy kind lives in the same `site_copy` table.
  - `default: ''` means the bundled original.
  - A replacement is stored as JSON: `{path, alt, position}`.
  - "Restore original" deletes the row, as it does for words.
- **Bucket:** `site-images` (`20261216181432_site_images`). Public read,
  admin-only write (`has_role(_, 'admin')`, the same as `site_copy`).
  JPEG/PNG/WebP/AVIF only, 10 MB. There is no anon SELECT policy
  (surface.sql rule 8).
- **`<CopyImage k original={…}>`:**
  - Draws the original exactly as before: the same `<picture>`, srcsets and
    tuned `object-position`. A replacement goes through the render endpoint
    at 768/1280/1920.
  - While editing, a **Change photo** button on the photo opens the upload,
    description and "keep in view: Top / Middle / Bottom" controls.
  - Nothing is drawn until the stored copy has loaded, so a replaced hero
    never flashes the old photo first.
  - The photo editor is lazy-loaded, so the Supabase client stays out of the
    context and out of the page tests.
- **Photos covered (7):**
  - Heroes: Home marquee, Calendar, Concessions, Rentals.
  - Background photos (decorative, so no description needed): About, History,
    Volunteer.
- **Rules:**
  - A replacement for a non-decorative photo must be described before it
    saves.
  - Uploads happen when the photo is chosen, so one abandoned by Cancel stays
    in the bucket. Nothing links to it.
  - Who can edit is unchanged: admins and superadmins with two-step sign-in,
    as for site copy. Tom said "staff"; site copy has always been admin-only.
- **Not covered:**
  - Images that come from data are already edited where that data lives:
    posters, milestones, passes, DVDs, festival hero, Backstage, slides.
  - Logos.

### 3. Disclosure arrows

- **`DisclosureChevron`** (`src/components/ui/disclosure-chevron.tsx`) points
  right, and turns to point down when open.
- **Now using it:**
  - CollapsibleSection, which covers every admin collapsible section.
  - Transactions rows, Undelivered orders, Square link panel, Host
    dashboard's event info, Sales report rows and the Audit log.
- **Also changed:**
  - The shared `ui/accordion` and `ui/navigation-menu` primitives.
  - Color Lab's collapsed pill.
- **Left alone:** menus, selects and pagers. A dropdown's static down arrow
  means "opens a list below", and left/right arrows page.
- **Enforced by a test:** `disclosure-chevron.test.ts` fails on a
  state-driven `rotate-180` or a `ChevronUp` outside the select scroll
  button. It fails on main and passes on this branch. The rule is in
  CLAUDE.md.

## Verification

- tsc (app), check:worker and vitest (138 files, 1548 tests) pass.
- New tests:
  - Image model: parse, round trip, restore deletes the row, description
    required unless decorative.
  - The registry test checks `<CopyImage k>` keys and image defaults.
- Staging:
  - The migration is pushed and the bucket exists as declared.
  - surface.sql returns 0 rows.
- Browser checks on staging: see below.

### In the browser (localhost --mode staging, as superadmin, 16 Dec 2026)

- **About:**
  - Edit page showed "Change photo" on the background. Uploading a photo
    previewed it at once.
  - Save, then reload: the replacement stayed.
  - Restore original + Save left 0 photo rows in `site_copy`.
  - No "Also on this page" panel, which is right: every About field is on
    screen.
- **Staging has no image render endpoint.** `/render/image` returned 403
  FeatureNotEnabled there, while production serves it (an existing pass image
  returned 200). The replacement first showed broken on staging, so
  `CopyImage` and the preview now fall back to the uploaded file itself when
  a resized copy fails.
- **Accessibility:** the panel listed exactly the three fields `LegalDoc`
  takes as strings: small heading, page title, last-updated date.
- **Home:**
  - The "Change photo" button sits clear of the headline.
  - Saving a new marquee photo with no description was refused: "“Marquee
    photo”: describe the new photo for people who can’t see it." Then
    cancelled.
- **Admin › Pages:**
  - No Site copy tab.
  - CollapsibleSection's arrow points down when open and right when
    collapsed.
- **Test uploads:** two remain in staging's `site-images` (`about/…`,
  `home/…`). Nothing points at them.

### Production (16 Dec 2026)

- **Database:** migration `20261216181432_site_images` pushed. The bucket's
  types and limit and its three admin policies are as declared, and
  surface.sql returns 0 rows.
- **Before deploying:** production matched main chunk for chunk (204/204).
  The bundle carries the production ref and not staging's.
- **Worker:** `503a302b`, rollback `77ec53c4`.
- **Live checks:**
  - Eight pages return 200 and serve the new entry bundle.
  - Home and Concessions show their original photos with no broken images.
  - "Edit page" shows for a superadmin.
- No photo has been replaced on production.

## Follow-up: crop and focus point (Tom, 16 Dec 2026)

Tom asked whether the uploader could crop or size a photo. It couldn't: sizing
was automatic, and framing was only Top / Middle / Bottom. Built:

- **Crop before upload:**
  - Choosing a photo opens the crop tool History and Press already use
    (`ImageCropDialog`: drag, pinch, scroll or slider zoom, arrow keys).
  - Two optional props added to it:
    - `shapes`: "As the photo is" (zoom and move only), 3:2 and 16:9.
    - `onSkip`: "Use without cropping", which uploads the file untouched
      rather than re-encoding it.
  - History and Press pass neither and are unchanged.
  - A crop is saved as a JPEG at most 2400 wide.
- **"Crop this photo":** re-crops what is shown now, either the replacement or
  the bundled original (its widest srcset file). The result is uploaded as a
  replacement.
- **Focus point replaces Top / Middle / Bottom:**
  - Click the spot that must stay in view, or use the arrow keys (5%, or 20%
    with Shift).
  - Stored as `focus: {x, y}` in whole percentages and drawn as
    `object-position: x% y%`. That puts the point on screen at every width:
    the band is wide on a desktop and tall on a phone, so the two trim
    different sides.
  - Small Desktop (3:1) and Phone (3:4) previews show the trim.
  - A new photo starts centred.
  - Rows from the first version (`position: top|center|bottom`) still read,
    though none exist in either environment.
- **The popover stays open while the crop dialog is up.** The dialog is in
  its own portal, so working in it counted as clicking outside the popover;
  `onInteractOutside` now ignores clicks inside a dialog.

### Checked on staging (localhost --mode staging, as superadmin)

- **Rentals, "Crop this photo" on the original:**
  - The shape buttons appeared; 16:9 plus zoom gave "Use this crop", and the
    cropped photo uploaded and showed in the hero.
  - Clicking the left of the photo set the focus to 6% / 57%, and the Phone
    preview moved to keep "YOU" in view.
- **A new file:** "Use without cropping" uploaded the original file and reset
  the focus to the centre.
- **Save and reload:**
  - Described the photo, clicked the centre, then pressed ArrowUp twice:
    50% / 40%.
  - After Save and a reload, the alt text and `object-position: 50% 40%`
    were back.
- **Cleanup:** Restore original + Save left 0 photo rows on staging. The test
  uploads remain in the bucket, unreferenced.
- **Tests:** tsc, check:worker and vitest (138 files, 1550 tests) pass. New
  model tests cover focus parsing, clamping and rounding, and the
  legacy-position reads.

### Production (crop and focus point, 16 Dec 2026)

- **Worker:** `1e0f7df3`, rollback `503a302b`. There was no database change.
- **Live checks:**
  - Seven photo pages return 200 on the new entry bundle.
  - As superadmin on /rentals, Edit page → Change photo → "Crop this photo"
    loaded the original header into the crop tool from a blob URL, so the
    production CSP allows it. It offered the three shapes.
  - Cancelled; nothing was saved.
- **Follow-up, done the same day (#493):** the crop dialog had shipped in
  the main bundle, because `SiteCopyPage` imported `FieldEditor`, and through
  it `ImageFieldEditor`, statically. `FieldEditor` is lazy now.
  - Main entry: 1,223,868 → 1,201,505 bytes (gzip 379,449 → 372,234).
  - Production Worker `c6f30338`, rollback `1e0f7df3`.
  - Live, on /calendar as superadmin: the `ImageCropDialog` chunk was not
    fetched on page load, was fetched when "Crop this photo" was pressed, and
    opened the photo. Nothing was saved.
