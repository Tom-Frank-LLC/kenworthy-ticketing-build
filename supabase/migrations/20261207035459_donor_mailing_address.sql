-- A donor's mailing address, when they choose to give one (BRIEF-donor-address).
--
-- Staff (Dec 2026): online gifts reach Little Green Light, but "they're
-- difficult to merge without more info than a name". The sync matches an LGL
-- constituent by email, so a donor LGL already knows by another address, or by
-- post, arrives as a second record with a name and an email only. An address is
-- what lets staff tell it is the same person.
--
-- Both public checkouts (the Donate page, and a gift added to a ticket order)
-- now offer "Add my mailing address to my donor record". Unticked, nothing is
-- asked and these stay null. Ticked, all four are required (the functions check
-- it; the CHECK below only refuses a half-written address, so a row is either
-- an address or none). US-shaped: no country.
--
-- Read by: lgl.ts (adds it to the constituent) and Admin > LGL. Donations are
-- already admin-only to read; nothing here changes who can see a row.

ALTER TABLE public.donations
  ADD COLUMN IF NOT EXISTS donor_street text,
  ADD COLUMN IF NOT EXISTS donor_city text,
  ADD COLUMN IF NOT EXISTS donor_state text,
  ADD COLUMN IF NOT EXISTS donor_postal_code text;

ALTER TABLE public.donations
  ADD CONSTRAINT donations_donor_address_whole CHECK (
    (donor_street IS NULL AND donor_city IS NULL AND donor_state IS NULL AND donor_postal_code IS NULL)
    OR (donor_street IS NOT NULL AND donor_city IS NOT NULL AND donor_state IS NOT NULL AND donor_postal_code IS NOT NULL)
  ),
  ADD CONSTRAINT donations_donor_address_lengths CHECK (
    coalesce(length(donor_street), 0) <= 200
    AND coalesce(length(donor_city), 0) <= 100
    AND coalesce(length(donor_state), 0) <= 50
    AND coalesce(length(donor_postal_code), 0) <= 20
  );

COMMENT ON COLUMN public.donations.donor_street IS
  'Mailing address the donor chose to add to their donor record (all four or none). Sent to LGL as a street address.';
