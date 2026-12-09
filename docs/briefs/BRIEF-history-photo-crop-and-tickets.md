---
brief: history-photo-crop-and-tickets
title: Zoom-and-crop for History and Press photos; films-that-year across from each ticket; editable Centennial tickets
status: shipped
track: feature
date: 2026-12-09
shipped_in: ["#481", "#482"]
shipped_at: 2026-12-09
verified: true
---

# History: photo crop, films beside the tickets, editable tickets

## Ask (Tom, 9 Dec 2026)

1. Add a photo editor (zoom and crop) to the milestone upload tool on the
   History back end.
2. Try moving "On screen that year" off the milestones and next to the
   Centennial film tickets.
3. Make the film tickets editable like the milestones, so the team can add or
   replace them.

Follow-up the same day, after seeing it on staging:

4. Add the crop editor to the Press uploads too.
5. Put the film list across the timeline from the ticket instead of under it.
   A ticket that sat across from a milestone (1926, 1999) gets its own place,
   making two entries for that year.

## What was built

- **Crop editor** (`src/components/admin/ImageCropDialog.tsx`, math in
  `src/lib/imageCrop.ts`):
  - Choosing a photo opens a dialog with a fixed-shape frame.
  - Drag to move the photo. Zoom with the slider, pinch, scroll wheel, or + / −.
  - Arrow keys move the photo when the frame has focus.
  - The cropped JPEG (q 0.85) is what gets uploaded.
  - "Adjust" re-crops a photo that is already set, and "Replace" swaps it.
  - It is an opt-in `crop` prop on `PosterUpload`. Film and event poster
    uploads are unchanged.
  - Milestone photos: 16:9 at up to 1600 px, the shape the timeline card shows.
  - Press banner photo: 16:9 at up to 1600 px. Press article thumbnails: 16:9
    at up to 1200 px. Both shapes match how /press displays them.
  - Ticket art: 4:9 at up to 600 px, the shape of the original ticket art.
  - It never enlarges a small crop.
  - Built by hand rather than with a crop library: the need is small, and
    react-easy-crop's current majors postdate what could be vetted.
- **"On screen that year" moved** from every milestone card to the ticket
  rows: the ticket sits on one side of the spine and its printed year's films
  on the other. On a phone (one column) the list follows the ticket.
  - **Every ticket now has its own row.** In a year that also has milestones
    (1926 and 1999 today) the year gets two entries, and the ticket comes after
    that year's milestones (`timelineRows`).
  - A ticket year with no archived films leaves the far side empty.
  - Milestone years without a ticket no longer show films on the timeline.
    They are all still in the full film table below it.
- **Editable tickets:**
  - New table `centennial_tickets` (20261209204923), seeded with the eleven
    tickets.
  - The art moved from `src/assets` (hashed by Vite, so not storable) to
    `public/images/history/centennial/`.
  - New card under Admin › Pages › History, "Centennial Series tickets", to
    add, edit or delete a ticket, with front and back art through the crop
    editor.
  - The timeline places tickets by printed year exactly as before
    (`timelineRows`, now given the tickets as data).
  - The gold frame is unchanged and not editable.

## Design decisions

- **One ticket per year** (unique on a generated `printed_year`). The page
  places a ticket by its year, and two in one year have nowhere sensible to go.
  The editor turns 23505 into "There is already a ticket for 1999…".
- **Access mirrors `kenworthy_history`:** anyone reads, admin (and superadmin)
  writes, staff cannot.
  - `REVOKE ALL FROM anon` before `GRANT SELECT`: the project's legacy default
    privileges hand anon TRUNCATE on any new table. surface.sql caught this on
    the first run.
- **A photo already on the site is edited from a fetched blob.** The preview's
  plain load sits in the browser cache, and an `<img crossOrigin>` of the same
  URL was served that copy and failed on staging. Fetching it ourselves avoids
  that.
  - Re-cropping can only keep part of what is already saved. To zoom out
    further, upload the original again.

## Verification

- `tsc -p tsconfig.app.json`, `check:worker` and vitest (1499) pass.
- New tests:
  - `src/lib/imageCrop.test.ts` (10)
  - `CentennialTicket.test.ts`, now with tickets passed as data, plus cases for
    any order and no tickets
- anon_surface:
  - surface.sql reports no violations (locally and on staging), with
    `centennial_tickets` in the read allowlist.
  - Nine new behaviour cases pass in both permission models:
    - Anon reads 11 tickets.
    - Anon and buyers can't insert. Staff updates touch 0 rows.
    - Admin can insert, and superadmin can update.
    - A duplicate year gets 23505, and a blank front gets 23514.
  - The pre-existing L17 failure (15 vs 19 columns) is unrelated.
- Staging, follow-up (Worker `f0d30681`):
  - 11 ticket rows, and no milestone row carries a ticket.
  - 1999 reads "Gifted to the community", then the Fight Club ticket with its
    films across the spine. 1926 reads the same way with The General.
  - 1969: Midnight Cowboy on one side, its films on the other.
  - Press banner: choosing a photo opens the 16:9 crop window, and Cancel
    leaves the page photo unchanged. Thumbnails share the code, not clicked
    separately.
- Staging, first pass (migration pushed; Worker `05dcce7d`, rollback `d89bcb73`):
  - /history shows all 11 tickets from the table, with 0 broken images. Each
    ticket has its year's films beneath it, and no milestone card carries the
    list.
  - Milestone photo: a 3000×2000 grid cropped at about 2× zoom and dragged
    uploaded as a 1539×866 JPEG (16:9, not enlarged).
  - "Adjust" opened a same-origin seeded photo and a Supabase-hosted upload.
  - A new ticket's front and back cropped to 600×1350.
  - A 1999 date was refused with the message, and 1943 saved. The ticket
    showed on its own 1943 row between 1948 and the next milestone.
  - The test ticket row was deleted. Four test images remain in staging's
    `posters` bucket (`history/…`, unreferenced), because the CLI could not
    delete storage objects.

- Production (9 Dec 2026):
  - Migration `20261209204923_centennial_tickets` pushed: 11 tickets
    (1926–2023), and surface.sql returns 0 rows.
  - Worker `9cdb9af8`, with rollback `bafa99af`.
  - Live /history: 11 ticket rows, 44 ticket images with 0 broken, and a film
    list in every ticket row and none on milestones. 1999 and 1926 each read
    milestone then ticket.
  - No upload was done on production.

## Layout polish (after shipping, 9 Dec 2026)

Tom asked for two more changes:

- The "On screen that year" box spans the ticket frame's visible gold, top to
  bottom. The frame art has transparent margin, measured from its alpha
  channel as rows 30–1480 of 1519, so the box is inset by that much
  (`FRAME_VISIBLE_INSET`) rather than matching the image's outer edge.
- The box fills with as many films as fit, and "+N more" is pinned to its
  bottom. A fixed cap of 24 used to end the list at an arbitrary point in the
  box. The films are laid out, the ones that sit wholly inside are counted,
  and the rest are hidden. Hiding later films never moves earlier ones,
  because they wrap in order. It measures again when the box changes size or
  the archive loads. Phones keep the 24 cap.
- The year marker sits vertically centred beside the row's content on desktop,
  for milestones and tickets alike (`md:items-center` on the row, no top
  padding on the marker). On phones the marker stays at the top, beside a
  single column.

On staging (Worker `4d1491c6`):
- The box's top and bottom are 0 px off the visible gold on 1926, 1969, 1999
  and 2023.
- "+N more" sits 21 px from the box bottom on every ticket, with 29–35 films
  shown above it.
- The marker centre is 0 px off the row centre on ticket rows and on a
  milestone.

Shipped in #482 (9 Dec 2026): production Worker `2198c718`, with rollback
`9cdb9af8`. No database change. On live /history, all 11 tickets have the box
0 px off the gold at the top and bottom, and the marker 0 px off centre.
"+N more" sits 21 px from the box bottom on 10 tickets; 1988's films all fit.

## Not done / follow-ups

- The original upload is not kept, so a later re-crop can't zoom out past the
  saved crop.
- Replacing ticket art leaves the old file in storage, as milestone photos
  already do.
