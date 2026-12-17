# Kenworthy Ticketing — Task catalogue

> **Generated** by `scripts/generate-tasks.mjs` from the frontmatter in
> `docs/briefs/`. Do not hand-edit above the hand-maintained block —
> change a brief's frontmatter and re-run the script. Schema:
> [`briefs/.frontmatter-schema.md`](briefs/.frontmatter-schema.md).

**175 briefs** — 155 shipped, 7 built, 11 open, 0 needs triage, 2 closed.

## Built, not deployed

Code complete and merged. **Merging does not deploy** — only `wrangler deploy` does.

- `P0` **End-to-end security audit, second pass — every finding located, ranked and routed to a follow-up**<br>`security` — `#356` — [brief](briefs/BRIEF-security-audit-2026-10-06.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- `P1` **LGL constituent lookup fails — it sends a query parameter LGL does not accept**<br>`bug` — [brief](briefs/BRIEF-lgl-constituent-search-bad-parameter.md)
- `P1` **Pass holders let in at the door on the Square register count as attendance on the showing they came to**<br>`data` — [brief](briefs/BRIEF-square-door-admissions.md) · [notes](briefs/FINDINGS-square-sales-mirror.md)
- `P1` **The concession stand and every other Square category are reported from the Square copy, for any period back to 2022**<br>`data` — [brief](briefs/BRIEF-square-sales-report.md)
- `P2` **The current site ships as an iOS app (Capacitor), with online checkout working inside it**<br>`feature` — [brief](briefs/BRIEF-capacitor-ios-app.md) · [notes](briefs/../FINDINGS-ios-webview-origin.md)
- `P2` **The box office can see today's presales, and the checkout panel stops being painted over**<br>`feature` — [brief](briefs/BRIEF-pos-todays-presales.md) · [notes](briefs/FINDINGS-pos-revenue-sources.md)
- `P2` **Rebuild /rentals — marquee-led hero, a real marquee booking form, hourly day-view availability, and the official rate grid**<br>`feature` — [brief](briefs/BRIEF-rentals-page-overhaul.md)

## Open

- `P1` **Everyone who signs in needs an authenticator code, enforced on the server, not only asked for in the browser**<br>`security` — [brief](briefs/BRIEF-admin-mfa.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- `P1` **The box-office iPad takes cards through its Square Stand, from the Staff POS in the iOS app**<br>`feature` — [brief](briefs/BRIEF-ios-stand-reader.md)
- `P1` **The platform keeps its own copy of every Square sale since 2022, and pass sales, door admissions, concessions and history read from it**<br>`data` — [brief](briefs/BRIEF-square-sales-mirror.md) · [notes](briefs/FINDINGS-square-sales-mirror.md)
- `P2` **Comp tickets are issued but never delivered to the person receiving them**<br>`bug` — [brief](briefs/BRIEF-comp-ticket-delivery.md)
- `P2` **The Mailchimp campaign has never been able to send, because it queries a column that does not exist**<br>`bug` — [brief](briefs/BRIEF-mailchimp-campaign-dead-column.md)
- `P2` **Settle the privacy model for media buckets, and fix the one place it already broke**<br>`security` — [brief](briefs/BRIEF-media-bucket-privacy-model.md)
- `P2` **A released or failed card sale stops holding its assigned seat**<br>`bug` — [brief](briefs/BRIEF-seat-release-unique-index.md)
- `P2` **Establish whether Section 504 applies to the Kenworthy, and put the record behind it in place**<br>`ops` — [brief](briefs/BRIEF-section-504-compliance.md) · [notes](briefs/../accessibility-audit.md)
- `P3` **Anyone who signs in can add a passkey as a second factor, keeping their authenticator app as the backup**<br>`security` — [brief](briefs/BRIEF-admin-passkeys.md)
- `P3` **Let an event host check their own ticket holders in at the door**<br>`feature` — [brief](briefs/BRIEF-host-door-check-in.md)
- **Capture SMS consent at the box office**<br>`feature` — [brief](briefs/BRIEF-counter-sms-optin.md)

## Shipped

- **Newsletters — admins upload a newsletter; the home page offers it once in a popup with "Don't show this again"**<br>`feature` — `#495` — [brief](briefs/BRIEF-newsletter-popup.md)
- **Page photos swappable from Edit page; Site copy admin tab removed; one rule for expand/collapse arrows**<br>`feature` — `#489`, `#491`, `#493` — [brief](briefs/BRIEF-page-images-and-chevrons.md)
- **Site copy — admins edit the headings and text of every public page, on the page or from Admin › Pages**<br>`feature` — `#484` — [brief](briefs/BRIEF-site-copy-editing.md)
- **Zoom-and-crop for History and Press photos; films-that-year across from each ticket; editable Centennial tickets**<br>`feature` — `#481`, `#482` — [brief](briefs/BRIEF-history-photo-crop-and-tickets.md)
- **Today's Program — staff upload a visiting show's program; patrons read it at /program by QR code**<br>`feature` — `#479` — [brief](briefs/BRIEF-todays-program.md)
- **History timeline shows each Centennial Series ticket in its own printed year**<br>`ux` — `#474`, `#477` — [brief](briefs/BRIEF-history-centennial-tickets.md)
- **Donors can add their mailing address to their donor record at checkout, and it reaches Little Green Light**<br>`feature` — `#460` — [brief](briefs/BRIEF-donor-address.md)
- **Typed-in Fall Fundraiser sales are reported as one "Fall Fundraiser" category, not as tickets**<br>`data` — `#461` — [brief](briefs/BRIEF-fall-fundraiser-category.md)
- **Tickets sold in Square (register, Square Online, payment links) count toward sold, tier limits and capacity**<br>`data` — `#453` — [brief](briefs/BRIEF-square-sales-import.md)
- **A one-off event host signs in by emailed link and sees their own production's sales, read-only**<br>`feature` — `#414` — [brief](briefs/BRIEF-host-magic-link-view.md)
- **Archive films show public-domain posters from Wikimedia Commons, and a dead poster no longer renders broken**<br>`ux` — `#423` — [brief](briefs/BRIEF-archive-posters-commons.md) · [notes](briefs/FINDINGS-archive-posters-commons.md)
- **Rental tickets sold by Square payment link reach the door, and a signed rental creates its own unlisted listing**<br>`feature` — `#433`, `#434`, `#435`, `#436`, `#439` — [brief](briefs/BRIEF-rental-will-call.md)
- **A failed purchase or donation shows a persistent, high-contrast, icon-and-text error, not a vanishing toast**<br>`ux` — `#428` — [brief](briefs/BRIEF-checkout-error-visibility.md) · [notes](briefs/FINDINGS-ticket-declines-2026-11.md)
- **A general-admission price tier can have its own ticket limit, so a block like Preferred Seating sells out while General Admission keeps selling**<br>`feature` — `#427` — [brief](briefs/BRIEF-tier-ticket-limits.md)
- **A buyer can enter a promo code at checkout and get that code's ticket discount, priced by the same SQL function as every other discount**<br>`feature` — `#426` — [brief](briefs/BRIEF-promo-codes.md)
- **Every archive film opens its own page, and archive pages have a vintage-print look**<br>`ux` — `#422` — [brief](briefs/BRIEF-archive-film-pages.md)
- **The film archive is back, every archive film is a listing, and the History timeline is editable**<br>`feature` — `#415` — [brief](briefs/BRIEF-archive-listings.md)
- **The film archive searches every field, opens each film in admin, and films carry director and cast**<br>`feature` — `#417` — [brief](briefs/BRIEF-archive-search-and-credits.md) · [notes](briefs/FINDINGS-archive-credits-backfill.md)
- **The QBO Export books the month from Square's reports, so it matches Square and the Overview**<br>`bug` — `#410` — [brief](briefs/BRIEF-qbo-export-from-square.md) · [notes](briefs/FINDINGS-qbo-export-from-square.md)
- **The patron pays on the Square Stand at the patron-facing display, straight from the donation step**<br>`feature` — `#392` — [brief](briefs/BRIEF-stand-at-patron-display.md)
- **Linking a production or pass to Square ignores archived items, and an archived-only title says "unarchive" instead of "create"**<br>`bug` — `#401` — [brief](briefs/BRIEF-square-link-ignore-archived.md)
- **Rental contract takes an optional second theater-rental rate, and is set in Georgia at a smaller size**<br>`feature` — `#398` — [brief](briefs/BRIEF-contract-second-rate-classic-serif.md)
- **The event drawer shows the whole poster, not a 16:9 crop, when there is no trailer**<br>`ux` — `#395` — [brief](briefs/BRIEF-drawer-full-poster.md)
- **Create in Square works on an Event item limited to some locations, and the panel says why a showtime was not created**<br>`bug` — `#393` — [brief](briefs/BRIEF-square-create-showtime.md) · [notes](briefs/FINDINGS-square-create-showtime-locations.md)
- **A filled-in blank contract is linked to an existing rental request or creates one, so it gets a renter link, signing and review without duplicate requests**<br>`feature` — `#390` — [brief](briefs/BRIEF-blank-contract-link-request.md)
- **Rentals → Contracts lists every contract, blanks can be saved, contracts keep a version history and signed PDFs are archived, and downloads are named YYYY_MM_DD_Title**<br>`feature` — `#387` — [brief](briefs/BRIEF-contracts-tab.md)
- **Rental contract cost lines — rehearsal line, unused lines dropped, DCP fees TBD, no "(3.5%)", non-profit discount**<br>`feature` — `#386` — [brief](briefs/BRIEF-contract-cost-lines.md)
- **A patron-facing display at the box office mirrors the sale and lets the patron choose their own donation**<br>`feature` — `#384` — [brief](briefs/BRIEF-pos-patron-facing-display.md)
- **The blank contract's Term can list extra days (rehearsal, load-in) each with its own date and hours**<br>`feature` — `#379` — [brief](briefs/BRIEF-contract-term-extra-days.md)
- **A request's contract can set its own Term (date, hours, extra days), and Save says when it did not save**<br>`feature` — `#380` — [brief](briefs/BRIEF-contract-term-request.md)
- **A ticket purchase or gift no longer subscribes the buyer to the newsletter**<br>`bug` — `#382` — [brief](briefs/BRIEF-mailchimp-ecommerce-optin.md)
- **Staff can cancel a showing, and a cancelled showing disappears from every public listing**<br>`feature` — `#378` — [brief](briefs/BRIEF-showing-cancellation.md)
- **The /calendar month grid pages back through the last twelve months of showings, read-only**<br>`feature` — `#376` — [brief](briefs/BRIEF-calendar-past-listings.md)
- **The blank rental contract is a fillable worksheet that downloads whatever has been typed, with empty fields as ruled lines**<br>`feature` — `#375` — [brief](briefs/BRIEF-fillable-blank-contract.md)
- **A blank printable contract, a point person on each rental request, and Print that produces the same PDF as Download**<br>`feature` — `#373` — [brief](briefs/BRIEF-contract-blank-assignee-print.md)
- **Donors and film-pass buyers are asked about the newsletter, and nobody is subscribed without saying yes**<br>`feature` — `#369`, `e1d03aa` — [brief](briefs/BRIEF-newsletter-opt-in-everywhere.md)
- **Rental contract PDFs render filled-in values cleanly, with no strikethrough and no displaced values**<br>`bug` — `#372` — [brief](briefs/BRIEF-rental-contract-pdf-fill.md) · [notes](briefs/../FINDINGS-contract-pdf-html2canvas.md)
- **No known-vulnerable package ships to the browser — TipTap 3, react-router 7, SheetJS 0.20.3, Dependabot backlog triaged**<br>`security` — `#365`, `bae77aa` — [brief](briefs/BRIEF-sec-deps.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- **qbo-sync is safe to deploy, debug probes cannot be deployed, counter gifts need a Square payment, and every function import is pinned**<br>`security` — `#366`, `29c8ebc` — [brief](briefs/BRIEF-sec-wave2-functions.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- **Public checkouts and the donation form are rate limited and behind Turnstile, create no account for a refused request, and say nothing internal**<br>`security` — `#361`, `67b1259` — [brief](briefs/BRIEF-sec-checkout-abuse.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- **Sign-in redirect stays on the site, sign-out clears the device, email preheaders are escaped, stored URLs are http(s) only**<br>`security` — `#359`, `de88e39` — [brief](briefs/BRIEF-sec-client-hygiene.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- **Identity is auth.users and a session is not a role — buyers cannot sign in, edit their identity, or pass as staff**<br>`security` — `#360`, `0d9cf1a` — [brief](briefs/BRIEF-sec-identity.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- **A tiered showing refuses a ticket with no tier, and a multi-pass order is fulfilled by its last sticker, not its first**<br>`security` — `#358`, `eeebe93` — [brief](briefs/BRIEF-sec-pricing.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- **Anon can no longer read film terms, staff ids, promo codes or bucket listings, or call the audit switches; sold showings cannot be deleted**<br>`security` — `#362`, `2f6512c` — [brief](briefs/BRIEF-sec-rls-regressions.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- **Staff can no longer read payroll, book unpaid card sales, double-refund, or write the audit log in someone else's name**<br>`security` — `#363`, `b927dba` — [brief](briefs/BRIEF-sec-staff-boundaries.md) · [notes](briefs/../AUDIT-security-2026-10-06.md)
- **Films and events carry a runtime set once on the title, which every show inherits and which can be hidden from the public page**<br>`feature` — `#354` — [brief](briefs/BRIEF-production-runtime.md)
- **A runtime is set only on the film or event; showings carry none, and the listing and calendar keep a show until it ends**<br>`data` — `#355` — [brief](briefs/BRIEF-runtime-production-only.md)
- **A film pass type can be marked pickup only, so buyers cannot have it posted**<br>`feature` — `#353` — [brief](briefs/BRIEF-film-pass-pickup-only.md)
- **The POS sandbox banner shows only on the sandbox, and the show picker lists non-ticketed events disabled with a reason**<br>`bug` — `#351`, `#352` — [brief](briefs/BRIEF-pos-sandbox-banner-and-show-picker.md)
- **Admins can create a Square team member from the Team roster, and the Square badge stops implying onboarding**<br>`feature` — `#349` — [brief](briefs/BRIEF-square-create-team-member.md) · [notes](briefs/FINDINGS-square-team-member-status.md)
- **A single PDF upload gives the festival page its flip-through, and an admin can put the festival between seasons**<br>`feature` — `#345` — [brief](briefs/BRIEF-festival-pdf-and-offseason.md)
- **The admin Team tab holds one Team Members sub-tab with roles, linking and bios; Labor vs Sales lives in Analytics; the two pie charts are ranked bars**<br>`ux` — `#342` — [brief](briefs/BRIEF-backend-cleanup-team-analytics.md)
- **The home page's staff-pick band is framed in the marquee lights, under a "Staff Pick / What We're Watching" header, and the pick titles drop to h3**<br>`ux` — `#338` — [brief](briefs/BRIEF-curator-marquee-header.md)
- **After adding a movie or live event, Listings opens sorted by date added so the new title is on top**<br>`ux` — `#343` — [brief](briefs/BRIEF-listings-date-added-default.md)
- **The marquee ring's side columns sit directly under the top and bottom runs' corner bulbs, at every weight**<br>`ux` — `#340` — [brief](briefs/BRIEF-marquee-corner-alignment.md)
- **Staff and the rental contract read theatre-rental times as 6:30 PM, not 18:30**<br>`ux` — `#339` — [brief](briefs/BRIEF-rental-request-12h-time.md)
- **The concessions page opens on a photograph of the stand, with its own centred header over it**<br>`ux` — `#334` — [brief](briefs/BRIEF-concessions-hero-photo.md)
- **The admin dashboard loads a fraction of what it did, and the public pages stop re-downloading the catalogue on every navigation**<br>`ux` — `#333` — [brief](briefs/BRIEF-site-performance.md) · [notes](briefs/FINDINGS-site-performance.md)
- **Deleting a price tier and saving never duplicates tiers again, and the duplicates already in production are repaired**<br>`data` — `#327` — [brief](briefs/BRIEF-duplicate-tiers-fix.md) · [notes](briefs/../FINDINGS-duplicate-price-tiers.md)
- **A film can be ticketed through an outside site, the way an event can, and nothing sells against it here**<br>`feature` — `#329`, `#331` — [brief](briefs/BRIEF-movie-external-ticketing.md)
- **One SQL function prices and writes every paid ticket order, so the arithmetic exists once**<br>`ops` — `#316`, `#317`, `#318`, `#320`, `#324` — [brief](briefs/BRIEF-pricing-rpc.md) · [notes](briefs/FINDINGS-square-order-arithmetic.md)
- **Staff can add ticket discounts (percent, $ per ticket, $ per order) that reconcile with Square to the cent**<br>`feature` — `#311`, `#312`, `#314` — [brief](briefs/BRIEF-ticket-discounts.md) · [notes](briefs/FINDINGS-square-order-arithmetic.md)
- **Admins manage staff and host accounts; only a superadmin touches admins and superadmins**<br>`security` — `#305` — [brief](briefs/BRIEF-admin-account-role-management.md)
- **Every pay button and the ticket receipt state the refund policy, and Terms §6 says the same thing**<br>`ux` — `#309` — [brief](briefs/BRIEF-nonrefundable-microcopy-scan.md) · [notes](briefs/../FINDINGS-nonrefundable-contradiction-scan.md)
- **Staff are emailed about every marquee and rental request, and admins choose who**<br>`feature` — `#307` — [brief](briefs/BRIEF-staff-notifications.md)
- **Links to past showings land on a real page instead of a 404 or a silent bounce**<br>`bug` — `#299` — [brief](briefs/BRIEF-past-event-graceful.md) · [notes](briefs/FINDINGS-past-event-visibility.md)
- **Crawlers and share previews see each page's own title, card and JSON-LD**<br>`feature` — `#294` — [brief](briefs/BRIEF-seo-crawlability.md)
- **The Backstage masthead is a full house, laid out like the calendar hero**<br>`ux` — `#293` — [brief](briefs/BRIEF-backstage-hero-full-house.md)
- **Audit and remediate the site against WCAG 2.2 AA, public money-paths first**<br>`ux` — `#289`, `#290` — [brief](briefs/BRIEF-accessibility-ada.md) · [notes](briefs/../accessibility-audit.md)
- **The lockup stops collapsing at 1024, and the phone "K" is the palette's own near-white**<br>`ux` — `#260` — [brief](briefs/BRIEF-header-lockup-collapse-and-white-k.md)
- **A calendar day draws every showing on it, and the week row grows to suit**<br>`ux` — `#261` — [brief](briefs/BRIEF-calendar-cells-fit-all-showings.md)
- **The ticketing page shows every upcoming showtime of its production**<br>`ux` — `#263`, `#264` — [brief](briefs/BRIEF-listings-showtimes-on-showing-page.md)
- **On a phone, list titles get a second line and the curator's band stops padding itself out**<br>`ux` — `#259` — [brief](briefs/BRIEF-mobile-list-titles-curator-space.md)
- **On a phone the header carries the "K" mark, centred between the menu and Tickets**<br>`ux` — `#257` — [brief](briefs/BRIEF-mobile-header-k-mark.md)
- **Admin dashboard — a lit section title, more breathing room, clustered tabs**<br>`ux` — `#248` — [brief](briefs/BRIEF-admin-dashboard-breathing-room.md)
- **Inventory what on the site would be flagged as AI-generated, and decide how to disclose it**<br>`docs` — `#247` — [brief](briefs/BRIEF-ai-provenance-audit.md) · [notes](briefs/../FINDINGS-ai-provenance.md)
- **Month calendar opens with the current week as the top row**<br>`ux` — `#242` — [brief](briefs/BRIEF-calendar-current-week-top.md)
- **On a phone, a tapped calendar day opens under its own week**<br>`ux` — `#249` — [brief](briefs/BRIEF-calendar-mobile-day-accordion.md)
- **An online gift requires an email, and a stuck gift can be given one**<br>`bug` — `#245` — [brief](briefs/BRIEF-donation-requires-email.md)
- **"Enquire about booking Backstage" opens a Backstage-scoped form, not the theatre rental sheet**<br>`ux` — `#224` — [brief](briefs/BRIEF-backstage-enquiry-form.md)
- **Cut the live domain over to kenworthy.org**<br>`ops` — `#230` — [brief](briefs/BRIEF-golive-domain-cutover.md) · [notes](briefs/../RUNBOOK-golive-kenworthy-org.md)
- **Live Events manages its own showings, and one door replaces two create buttons**<br>`ux` — `#226` — [brief](briefs/BRIEF-live-events-section-ux.md)
- **A page with nothing to sell can be a curator's pick**<br>`feature` — `#218`, `#220`, `#222`, `#223` — [brief](briefs/BRIEF-manual-curator-slide.md)
- **Port the type bump and rentals hero to phone widths**<br>`ux` — `#235` — [brief](briefs/BRIEF-mobile-layout-pass.md)
- **Every online sale registers in Square as "Custom Amount" — the DIGITAL fulfillment is malformed**<br>`bug` — `#233` — [brief](briefs/BRIEF-square-order-falls-back-to-bare-payment.md)
- **Shorter hero, larger site-wide type, and a preview pane that clears the nav**<br>`ux` — `#228`, `#195` — [brief](briefs/BRIEF-ui-polish-hero-fonts-sticky.md)
- **An admin adds a whole run of showtimes in one pass, and is told exactly which ones landed**<br>`feature` — `#203`, `#208` — [brief](briefs/BRIEF-batch-showtimes.md)
- **Give each film pass its own purchase page**<br>`ux` — `#207` — [brief](briefs/BRIEF-film-pass-detail-pages.md)
- **A free showing can be marked "no ticket needed", and then says Free instead of offering a purchase**<br>`feature` — `#206` — [brief](briefs/BRIEF-free-no-ticket-showings.md)
- **The Support menu sits on top of the Tickets button at tablet width**<br>`bug` — `#216` — [brief](briefs/BRIEF-header-nav-overlap-768.md)
- **An admin can mark a showing sold out by hand, which closes online sales without hiding the showing**<br>`feature` — `#213` — [brief](briefs/BRIEF-manual-sold-out.md)
- **A production can carry more than one genre, stored the way the DVD library already stores them**<br>`feature` — `#199`, `#200`, `#204` — [brief](briefs/BRIEF-multiple-genres.md) · [notes](briefs/../FINDINGS-genre-backfill.md)
- **The rentals availability table pushes /rentals sideways on a phone**<br>`bug` — `#216` — [brief](briefs/BRIEF-rentals-mobile-table-overflow.md)
- **A formatted description reads formatted in the listing previews, not just on the ticket page**<br>`bug` — `#212` — [brief](briefs/BRIEF-richtext-preview-surfaces.md) · [notes](briefs/FINDINGS-richtext-description-surface.md)
- **A curator's pick can be a whole run or a single night, and says which**<br>`feature` — `#201` — [brief](briefs/BRIEF-showing-level-curator-pick.md)
- **Concessions moves off the home page to /concessions, framed in the marquee bulbs**<br>`ux` — `#186`, `#188`, `#189`, `#190` — [brief](briefs/BRIEF-concessions-marquee-border.md) · [notes](briefs/FINDINGS-marquee-bulb-border.md)
- **Tighten the hero, put search on the Upcoming row, and give the curator's pick a carousel**<br>`ux` — `#195` — [brief](briefs/BRIEF-home-layout-search-carousel-preview.md)
- **Listings show the other showtimes inline and play trailers in a lightbox**<br>`ux` — `#187` — [brief](briefs/BRIEF-listings-showtimes-trailer.md)
- **Movies and events can be linked to a Square catalog item again, not only dismissed**<br>`bug` — `#185` — [brief](briefs/BRIEF-square-link-movies-events-ui.md)
- **A hidden Backstage page, reached only by clicking the neon sign**<br>`feature` — `#143`, `#152`, `#153` — [brief](briefs/BRIEF-backstage-page.md)
- **Show run times as hours + minutes, not raw minutes**<br>`ux` — `#181` — [brief](briefs/BRIEF-runtime-format.md)
- **Split the counter tools into a Staff section, with Print QRs in it**<br>`ux` — `#172` — [brief](briefs/BRIEF-staff-section-print-qr.md)
- **Description fields get a formatting toolbar, and the render path is sanitised to match**<br>`feature` — `#170` — [brief](briefs/BRIEF-richtext-descriptions.md) · [notes](briefs/FINDINGS-richtext-description-surface.md)
- **A searchable Transactions log of confirmed Square and site sales, with reconciliation**<br>`feature` — `#161` — [brief](briefs/BRIEF-transactions-tab.md) · [notes](briefs/FINDINGS-transactions-tab.md)
- **Missing Ticket Confirmation & Account Emails**<br>`ops` — `a72aabe`, `23d6bd3`, `202c6a2`, `cb17100`, `fc44c33`, `6ddfa72`, `3de95a8`, `#91`, `2bb68d4` — [brief](briefs/BRIEF-ticket-email.md)
- **Every admin table becomes a collapsible section, and the tabs get a consolidation map**<br>`ux` — `#151` — [brief](briefs/BRIEF-admin-collapsible-sections.md)
- **The admin Overview reads the theatre's real revenue, from Square**<br>`bug` — `#142`, `#144`, `#145`, `#147` — [brief](briefs/BRIEF-analytics-square.md) · [notes](briefs/FINDINGS-analytics-square.md)
- **Send a ticket confirmation for box-office (StaffPOS) sales**<br>`feature` — `#91`, `bb9a506` — [brief](briefs/BRIEF-pos-ticket-delivery.md)
- **Re-activate phone capture and connect Twilio SMS**<br>`ops` — `#86`, `#90`, `#96`, `#98`, `#104`, `#105`, `#118`, `#119`, `#122`, `#124`, `070efee`, `dd1dc71`, `b3dfb97`, `62c6559`, `4354dbc`, `ba2d03c`, `1f63153`, `da670a8`, `1ea3a23` — [brief](briefs/BRIEF-reactivate-phone-sms.md)
- **Make ticket / event / MET / film-pass sales write catalogued line items in Square**<br>`data` — `#103`, `9d5876a` — [brief](briefs/BRIEF-square-line-items.md)
- **Fix staging password-reset "email rate limit" — wire the Send Email hook to Resend**<br>`ops` — [brief](briefs/BRIEF-staging-auth-email-hook.md)
- **Restore venue + event date/time to film/event/MET items via the Square API — safely**<br>`ops` — `#85`, `3b26771`, `c095abd` — [brief](briefs/BRIEF-square-venue-date-api.md)
- **Color Lab as a live, session-only theme override on the real site**<br>`ux` — [brief](briefs/BRIEF-colorlab-live-session.md)
- **Temporarily hide phone fields on purchases; require email (until SMS is wired)**<br>`ops` — `#84`, `3f186ad` — [brief](briefs/BRIEF-disable-phone-until-sms.md)
- **System-wide rule — no ticket/purchase for a past showing (hide the button, enforce on the server)**<br>`bug` — `#102`, `c551357` — [brief](briefs/BRIEF-past-no-purchase.md)
- **Add the Privacy Policy + Terms of Use pages + footer links**<br>`ux` — `#82`, `2c70348` — [brief](briefs/BRIEF-privacy-page-footer.md)
- **Raise default readability & font size across the platform (older patron base)**<br>`ux` — `#100`, `#101`, `36203da`, `ac3e857`, `fc2765d8` — [brief](briefs/BRIEF-readability-font-size.md) · [notes](briefs/FINDINGS-readability-font-size.md)
- **Register platform transactions in Square correctly — cash tenders + ticket/pass attribution**<br>`ops` — `#103`, `9d5876a` — [brief](briefs/BRIEF-square-transaction-registration.md)
- **Activity log — make it admin-only + close coverage gaps (it already exists)**<br>`security` — `f697800` — [brief](briefs/BRIEF-activity-log-admin-only.md) · [notes](briefs/BRIEF-activity-log-admin-only-OUTCOME.md)
- **Calendar view — drop the redundant per-entry date/time line so titles get more room**<br>`ux` — `99cc1d8` — [brief](briefs/BRIEF-calendar-entry-date-declutter.md)
- **🚨 EMERGENCY — Square catalog over-pull flooded concessions on the LIVE site**<br>`bug` — `#78`, `20e5d3f`, `5b5ab23` — [brief](briefs/BRIEF-concessions-square-overpull.md)
- **Film-pass admin — search, status filter/sort, delete cancelled**<br>`feature` — [brief](briefs/BRIEF-film-pass-admin-search.md)
- **Generalize pass eligibility (festival passes + per-showing use limits)**<br>`feature` — `#52`, `e216dfa` — [brief](briefs/BRIEF-film-passes-eligibility-architecture.md)
- **Gate the DVD page + nav entries to logged-in users only**<br>`security` — `c90637c` — [brief](briefs/BRIEF-gate-dvds-login.md)
- **In-app "Invite / Add staff member" (create account + assign role)**<br>`ops` — `#62`, `481772b` — [brief](briefs/BRIEF-invite-staff.md) · [notes](briefs/BRIEF-invite-staff-OUTCOME.md)
- **Make the listing preview pane a vertical two-column split (portrait artwork + info)**<br>`ux` — [brief](briefs/BRIEF-listing-preview-vertical-split.md)
- **Fix the footer newsletter signup + switch ticket-checkout marketing to opt-OUT**<br>`ops` — [brief](briefs/BRIEF-mailchimp-signup-optout.md)
- **Press page + admin Press tab**<br>`ux` — `42cda95` — [brief](briefs/BRIEF-press-page.md)
- **Full RLS / permissions audit before launch**<br>`security` — `#59`, `43496e8` — [brief](briefs/BRIEF-rls-security-audit.md) · [notes](briefs/FINDINGS-rls-security-audit.md)
- **Seating is per-showing, venue owns the map — fix + seed the venue**<br>`bug` — `7545b35` — [brief](briefs/BRIEF-seating-per-showing.md)
- **The 1000-row cap on the movie picker — fix and data audit**<br>`data` — `f01527f` — [brief](briefs/BRIEF-showing-movie-1000-cap.md)
- **Staff bios — admin management + "Kenworthy Staff" on About Us**<br>`ux` — `#55` — [brief](briefs/BRIEF-staff-bios.md)
- **"Add to calendar" on the ticket page, email, and SMS**<br>`ops` — [brief](briefs/BRIEF-add-to-calendar.md)
- **Calendar/listings polish + admin Hiring**<br>`ux` — [brief](briefs/BRIEF-calendar-listings-hiring.md)
- **Publish the Color Lab team tool at /colorlab.html**<br>`ux` — [brief](briefs/BRIEF-colorlab-page.md)
- **Fill in About / Hiring / Volunteer from kenworthy.org, remove Plan a Visit**<br>`ux` — `53ad127` — [brief](briefs/BRIEF-content-pages.md)
- **Turn off patron login (staff/admin-only auth), keep the data model**<br>`security` — `c90637c`, `cb7a22f` — [brief](briefs/BRIEF-disable-member-login.md)
- **Donation wiring — verify, fix the missing email, add checkout donations (tax-free)**<br>`ops` — [brief](briefs/BRIEF-donations.md)
- **Restore the DVD inventory**<br>`data` — `65503b1` — [brief](briefs/BRIEF-dvd-inventory-import.md)
- **Brand the default email template — logo, site colors, correct name**<br>`ops` — `#50`, `#51`, `abdf6ef` — [brief](briefs/BRIEF-email-branding.md)
- **Film Passes — physical, activated-on-handoff, in-person only**<br>`feature` — [brief](briefs/BRIEF-film-passes.md) · [notes](briefs/FINDINGS-film-passes.md)
- **Mail fulfilment queue — a posted pass is not a mailed pass**<br>`feature` — `999d5bb` — [brief](briefs/BRIEF-mail-fulfillment-queue.md)
- **Stop blank pages after deploy — serve the app shell NetworkFirst**<br>`ops` — [brief](briefs/BRIEF-pwa-shell-networkfirst.md) · [notes](briefs/FINDINGS-pwa-shell-networkfirst.md)
- **Rental requests — multi-day dates + "Generate Invoice" (Square)**<br>`ops` — `a8ee428` — [brief](briefs/BRIEF-rental-multiday-invoice.md)
- **Scanner + film-pass redemption refinements, purchase type, POS scanner**<br>`feature` — [brief](briefs/BRIEF-scanner-filmpass-pos.md)
- **Searchable movie picker when creating a showing**<br>`feature` — [brief](briefs/BRIEF-showing-movie-search.md)
- **Square Labor — end-to-end functionality & wiring test**<br>`ops` — [brief](briefs/BRIEF-square-labor-testing.md) · [notes](briefs/FINDINGS-square-labor-testing.md)
- **Square production cutover — audit + fix the sandbox-locked functions**<br>`ops` — `7f465d1` — [brief](briefs/BRIEF-square-production-cutover.md)
- **Rename "Get Tickets" → "Tickets" and add a "Film Pass" button beside it**<br>`feature` — `a046ca3` — [brief](briefs/BRIEF-tickets-filmpass-buttons.md)
- **Admin Dashboard — Listings Section Improvements**<br>`ux` — [brief](briefs/BRIEF-admin-listings.md)
- **Listings Show Times One Hour Off — Diagnose & Fix**<br>`bug` — `e15beb7` — [brief](briefs/BRIEF-listings-time-offset.md) · [notes](briefs/FINDINGS-listings-time-offset.md)
- **Restore Per-Year Movies on the History Page**<br>`ux` — `3bf4256` — [brief](briefs/BRIEF-restore-history-movies.md)
- **Online Ticket & Film-Pass Purchases Take No Payment**<br>`ops` — `#103`, `9d5876a` — [brief](briefs/BRIEF-square-ticket-payments.md)
- **Update the Handoff Doc (`PLATFORM.md`) to Match Reality**<br>`feature` — `22daa6a` — [brief](briefs/BRIEF-update-handoff-doc.md)
- **Enrich the Showing / Ticketing Page with Drawer Elements**<br>`ux` — [brief](briefs/BRIEF-showing-page-media.md)

## Closed without shipping

- **A schema rebuilt from migrations after Supabase's Oct 30 change keeps every Data API grant production has** — The migrations already reproduce production's grants with no Supabase default ACL. `seats` is granted by the loop in 20260810165116, which a text search for GRANT cannot see.
- **Temporarily remove the screened-films Archive — preserve for post-launch** — superseded

## Briefs with no frontmatter

The generator cannot place these. Add frontmatter per the schema.

- `BRIEF-ada-accessibility-audit.md`
- `BRIEF-security-audit-e2e.md`
- `BRIEF-silent-film-festival-page.md`

---

## Tracked outside the brief system

Hand-maintained. The generator copies this block through untouched, so
anything here survives regeneration. Give an item a brief when it grows one,
then delete it from here.

<!-- HAND-MAINTAINED:START -->

### 🔴 History page images broken (Lovable asset stubs)
The 10 archival photos in `src/assets/history/*.jpg.asset.json` are **Lovable CDN pointers**, not real files — their `url` fields are Lovable-internal (`/__l5e/...`) paths that don't resolve on Cloudflare. Unlike movie posters, there is no WordPress source to rehost from; the actual JPEGs live only on Lovable's R2 storage.
**Fix (do while Lovable is still accessible):** retrieve the 10 originals from the Lovable project (preview page or asset export), drop real `.jpg` files into `src/assets/history/`, and change `History.tsx` imports from `*.jpg.asset.json` + `imgX.url` to direct `*.jpg` + `imgX` (same pattern as the logo and hero fixes). Fallback sources: kenworthy.org/history, or originals from KPAC.
**Urgency:** the retrieval window closes when Lovable is disconnected.

### ✅ `sign-contract` boot error — fixed 2026-08-11
`POST /functions/v1/sign-contract` was returning `BOOT_ERROR` (503) on prod, so **rental contract signing was broken**. Found while deploying ticket delivery. Fixed and deployed to production; it now returns its own `{"error":"Not authenticated"}` for an unauthenticated call.
**Cause (isolated, not guessed):** it imported `createClient` from `npm:@supabase/supabase-js@2.45.0` and `corsHeaders` from `npm:@supabase/supabase-js@2/cors`. Deno dedupes npm packages by name, so the `@2/cors` import resolved against the pinned 2.45.0 — and `./cors` was not added to that package's exports until after 2.50.0 (verified: absent in 2.45.0/2.50.0, present in 2.96.0). Both now come from `https://esm.sh/@supabase/supabase-js@2`, matching `guest-checkout`.
**`npm:` is not broadly unsafe** — `pdf-lib` was deliberately left on `npm:` and boots fine; leaving it there is what isolated the cause. What breaks is mixed `@supabase/supabase-js` versions, and packages needing node streams/zlib (`npm:qrcode` → pngjs).
**Still to verify:** only the boot was tested. A real signature run needs an admin session and a live rental request, so signing, PDF stamping and Ed25519 are unverified since the change — worth one manual contract signature before launch.
**Lesson worth keeping:** `deno check`/`deno test` passing says nothing about whether a function boots. Curl every function after deploy — and note that `verify_jwt = true` functions return a gateway 401 *before* booting, so an auth error can hide a dead function. Pass a valid anon key.

### 🟡 Three functions in the repo are deployed nowhere
`mailchimp-subscribe`, `mailchimp-ecommerce` and `lgl-sync-donation` — the three
this entry used to name — **are now live on both projects.** Re-measured
2026-08-19 by HTTP, not by the function list alone. What is actually missing:

- **`qbo-sync`** — 404 on both. A whole QuickBooks surface calls it:
  `QboExportTab` at three call sites, `PayrollExport` for `?action=status`, and
  the Chart of Accounts / Mappings / QBO Export tabs all render in
  `AdminDashboard.tsx:942-955`. In progress by intent — see
  [`briefs/FINDINGS-quickbooks-integration-state.md`](briefs/FINDINGS-quickbooks-integration-state.md)
  for what exists, what does not, and the staged path with the risk mitigated.
- **`mailchimp-webhook`** — 404 on both. This is the *inbound* endpoint Mailchimp
  calls on unsubscribe/cleaned. Outbound opt-out works (the UI calls the deployed
  `mailchimp-subscribe`); what is missing is the sync back when someone
  unsubscribes from the footer link in an email, so our opt-out state can drift
  from Mailchimp's.
- **`mailchimp-bootstrap`** — 404 on both. It is what registers the webhook URL
  and its shared secret with Mailchimp, so the webhook above was never set up.

Also undeployed but expected: `poster-identify`, `square-event-create-probe`,
`square-order-probe` — one-off tools and diagnostics, not wired to any UI.

### 🔴 Finish poster migration to production
Staging poster migration is progressing (~200/click due to Edge Function timeout). Production not yet run. Click "Run re-fetch" on each site's Superadmin page until `total: 0`. Confirm with:
`SELECT (SELECT COUNT(*) FROM movies WHERE poster_url LIKE '%kenworthy.org%') AS m, (SELECT COUNT(*) FROM events WHERE poster_url LIKE '%kenworthy.org%') AS e, (SELECT COUNT(*) FROM live_performances WHERE poster_url LIKE '%kenworthy.org%') AS p;`
**Improvement (optional):** add self-batching to `refetch-posters` so each invocation reports progress and needs fewer clicks (or a loop script). Currently manual and tedious.

### ✅ Comprehensive grants audit + single authoritative migration — done 2026-08-14
Delivered by PR #59 (`43496e8`), migration
`20260814214233_rls_permissions_hardening.sql`, with the role x table audit in
[`briefs/FINDINGS-rls-security-audit.md`](briefs/FINDINGS-rls-security-audit.md).
It states the intended privilege set per table explicitly rather than copying one
environment onto the other, and the audit records both projects as "now identical
in both grants and policies — which means the next drift shows up in a diff
instead of hiding."

### ✅ `profiles` table — authenticated can UPDATE — done 2026-08-14
The same hardening migration grants it: `GRANT UPDATE ON public.profiles TO
authenticated`. INSERT and DELETE stay revoked on purpose — rows are created by
the SECURITY DEFINER `handle_new_user()` and are never deleted by a client.

### 🟡 Merge Listings + Archive onto one paginated source of truth
Admin **Listings** (operational: now/soon) and superadmin **Archive** (history-page timeline) both draw on `movies`/`showings` but were separated to keep historical data out of screening analytics. Interim: Listings filters `is_active = true` (small, uncapped) and stats use `COUNT(*)`. Target: both share the tables via a server-side paginated hook (`useAdminListings.ts`, already written) with different query lenses; analytics documents how it excludes archival data. Deferred because it touches history page, archive tab, and analytics at once — unsafe pre-launch, not customer-facing.

### 🟡 Pricing tiers for ticketed events
Import captured a single `ticket_price` and missed price ranges (e.g. `$12–27`). ~11 events, mostly APOD theatrical productions and comedy shows. Schema supports tiers via `showing_price_tiers`; enter accurately via admin, verified against Square. Not a candidate for automated text scraping.

### 🟢 Letterboxd sync — log Kenworthy attendance to members' Letterboxd diaries
**Client goal:** Kenworthy members who also use Letterboxd opt in to have their attendance auto-logged — ideally when a ticket is **scanned at the door** (confirmed attendance), a diary entry is written to their Letterboxd account.
**Feasibility:** The seamless auto-sync **requires the official Letterboxd API with member OAuth** — writing to a member's account legitimately can only happen with their authorization via the API. There is no acceptable no-API path for the automatic version (scraping/storing member passwords is a security and ToS non-starter).
**Access risk:** Letterboxd API is request-only and their policy declines many use cases (analytics, recommendation, LLM, recreating paid-tier features). This use case — *feeding* diary entries *into* Letterboxd for a historic theater's members — is at least on-brand and doesn't obviously fall in the prohibited buckets, but approval is not guaranteed and they don't individually reply.
**Design (if approved):** member opts in → connects Letterboxd via OAuth (Authorization Code flow) → store their token → on ticket **scan** (attendance, not just purchase), create a Letterboxd log entry for that film + date. Match films via Letterboxd's search/catalog; may need to map our movie records to Letterboxd film IDs.
**Fallback (no API, always shippable):** offer members a "your Kenworthy viewing history" export formatted for Letterboxd's CSV diary import — opt-in, member-driven, no credentials, no approval needed. Less seamless, most of the value.
**Next step:** apply for API access describing the opt-in attendance-logging use case; in parallel, the CSV-export fallback can be built anytime.

### 🟢 TMDB integration — auto-fill film metadata & posters
Separate from Letterboxd. TMDB (The Movie Database) has an open, free, well-documented API purpose-built for film metadata. Use it in the **"add a movie" admin flow** to auto-populate synopsis, cast, runtime, genre, rating, and poster from a title lookup — reducing manual entry and providing a durable poster source for *future* films (complementing the one-time WordPress poster migration already done). Clean fit, no access gatekeeping. Good post-launch quality-of-life improvement for admins.

---

## Technical Debt

| Item | Priority |
|---|---|
| 3.7MB JS bundle — needs code splitting for mobile | 🟡 |
| No race-condition protection on seat booking | 🟡 |
| Tax rate hardcoded — confirm Moscow, ID jurisdiction & rate | 🟡 |
| Multi-day showings not in WP export (e.g. extra Cat Video Fest days) — verify/add manually | 🟡 |
| Historical archive under-represents multi-day runs — MEC export flattened recurrence; the `days`-field parse (`kenworthy_showings_fix.sql`) recovered most, but validate coverage | 🟡 |
| Home page `buildFeed` duplicates `useFeed` logic — consolidate | 🟢 |
| Drawer `DialogContent` missing `aria-describedby` (a11y warning) | 🟢 |
| Seat map not tied to specific venue room | 🟢 |
| Remaining npm vulnerabilities — 8, all dev-only in the Tailwind 3 toolchain (fix is Tailwind 4); production deps clean since #365 | 🟢 |
| Comp tickets (`HostDashboard` `COMP-` prefix) — verify they render a real QR and scan | 🟢 |

---

## Completed

| Item | Done |
|---|---|
| Migrate off Lovable → GitHub → Cloudflare Workers | ✅ |
| Staging + production Cloudflare Workers | ✅ |
| Staging + production Supabase projects, schema migrated | ✅ |
| Fix `gen_random_bytes` extensions-schema migration bug | ✅ |
| Grant anon SELECT on all public tables (root cause + migration) | ✅ |
| Grant service_role full CRUD (root cause + migration) | ✅ |
| Grant authenticated content-table writes its RLS gates (migration) | ✅ |
| Import full event history w/ correct Pacific-time handling (Moscow is Pacific, not Mountain — the original import used America/Boise and stored every showtime an hour early; fixed 2026-08-12) | ✅ |
| Add showings for live events (238) | ✅ |
| Recover missing multi-day showings from MEC `days` field (383+) | ✅ |
| Fix HTML entities in imported titles | ✅ |
| Fix drawer crash (`e.showings is undefined`) — calendar + home | ✅ |
| Pass `ticket_price` through FeedItem to drawer | ✅ |
| Real scannable QR on tickets (was decorative grid) | ✅ |
| Poster migration to Supabase Storage (full-res) — staging in progress | ✅ (staging) |
| Deploy Square edge functions to both projects | ✅ |
| Remove `lovable-tagger`, upgrade Vite | ✅ |
| Logo fix (SVG asset + inversion) | ✅ |
| Hero image fix (bundled, compressed) | ✅ |
| Calendar defaults to month view | ✅ |
| Home page layout restructure | ✅ |

<!-- HAND-MAINTAINED:END -->
