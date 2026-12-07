-- Aug–Sep 2026: link the Square variations that sold our past showings but were
-- never mapped, and have square-link-sync read those sales again.
-- BRIEF-square-sales-mirror piece 5; the table of what was matched, what was
-- left for a person and what is not a ticket is in
-- docs/briefs/FINDINGS-square-sales-mirror.md §5, and the same rows are in
-- docs/data/square-aug-sep-linking.csv.
--
-- Why these sales are missing: square-link-sync imports a Square sale only when
-- its variation is in showing_square_variations. These twenty variations were
-- made in the Square dashboard for August and early September shows before the
-- mapping existed (or alongside the one that was later mapped), so 988 tickets
-- ($10,493.00 gross) sold on them at the register and on Square Online never
-- reached the ticket list.
--
-- Only exact matches are here: the variation's own name carries the date and
-- time, and the production title matches, and exactly one showing starts then.
-- Nothing here is guessed from a sale date.
--
-- 1. The mappings.
--    tier_name: these showings either have no tiers or already map each tier
--    to another variation (UNIQUE (showing_id, tier_name)), so each row gets a
--    name that is not a tier: 'legacy-square:<variation id>'. square-link-sync
--    then finds no tier of that name and imports the ticket with no tier, as it
--    does for every untiered showing. Checkout never picks these rows: it looks
--    a variation up by the showing's real tier names, and these showings are
--    past. verified_at stays null: nothing was written to Square.
--    Inserted only where the showing exists, so the migration is a no-op on a
--    database without these showings (staging). ON CONFLICT DO NOTHING on both
--    unique keys makes it safe to run twice.
--
-- 2. The re-read. square-link-sync reads orders Square changed after
--    square_sales_sync_state.since, which only moves forward and is now about
--    today. Setting it back makes the next scheduled runs read every order
--    again (about six runs, as the first backfill did). Imports are idempotent
--    (UNIQUE tickets.square_import_ref), so what is already imported is skipped.
--    It goes back to 1 July, not 1 August: 121 of these tickets were presales
--    sold in July for the shows of 1–2 and 7 August. The same re-read also
--    brings in 15 July presales on variations already mapped, all for this
--    season's showings (Nutcracker 20 Dec 1 PM 7, Silent Film Festival Charlie
--    Chaplin Shorts 2 and Faust 3, Train Dreams 29 Aug 3). Orders last changed
--    before 1 July are not read.
--    Only ever moved back: if since is already earlier, it is left alone.

-- 1 ---------------------------------------------------------------------------
INSERT INTO public.showing_square_variations
  (showing_id, tier_name, square_item_id, square_variation_id, variation_name, price_cents)
SELECT v.showing_id, 'legacy-square:' || v.variation_id, v.item_id, v.variation_id, v.variation_name, v.price_cents
FROM (VALUES
  ('67f64548-d6f5-4ec8-8388-ad9926c41525'::uuid, 'F5PUH7SNKKD33LSCQFGWP7XI', 'Y3DPCZ56NBK6WRC5LEZB5FRI', 'Saturday, August 1 at 7 PM', 800),
  ('f3a4b622-c3f6-4a07-a218-f6028b6b034d'::uuid, 'ANZAV72HUQM4NL6JAG3BRNHR', 'VTJHI2KRVGUYZOB5QZ2332KD', 'General Admission ~ Sunday, August 2 at 3 PM', 2500),
  ('f3a4b622-c3f6-4a07-a218-f6028b6b034d'::uuid, 'ANZAV72HUQM4NL6JAG3BRNHR', '6T4ZPH6DA56KEHVK54ANKSEH', 'Youth ~ Sunday, August 2 at 3 PM', 1000),
  ('ae418415-db43-48fb-9810-c46276cd4f90'::uuid, 'F5PUH7SNKKD33LSCQFGWP7XI', '4UXQLYERQ5BOVRAN2LWAI3EI', 'Sunday, August 2 at 7 PM', 800),
  ('7ceb280a-a8f5-44e9-859c-3a24afa9473e'::uuid, 'G6K6OUP7PRU2AKKY2MZODIM7', 'BRRR4OBXSS4P2JBU2C4ZGDAM', 'Tuesday, August 4 at 7 PM', 800),
  ('8c64bfb4-7a00-4ad2-b9b9-f84578725400'::uuid, 'G7WRKB2ZAQLDC77X6E373JQ7', 'Y3RP44I4HVITTWDBRLTEY7Z2', 'Friday, August 7 at 7 PM', 800),
  ('3c828bac-7fb1-4c52-a493-ae99787d7cca'::uuid, 'RTRSET7HLO42PBO2JBCAVRXO', 'YGZP6OYEQEXCAF4AFG7IKF7V', 'Saturday, August 8 at 7 PM', 800),
  ('6e9dca2d-eb62-47e3-a43f-5e03e5742ee5'::uuid, '7O3UBZNKNAEPNNJKSPFYSA5O', 'SW4LMJXP4BCUZRKOA2VDM6MA', 'Wednesday, August 19 at 7 PM', 800),
  ('8cadff66-3607-44ea-8e13-4fbf6cf488c6'::uuid, 'FORIVOF4A7WZLNZEMDZ6OBHS', 'RMXV36U3O2TMVMLZ3V5JBVWJ', 'Adult - Thursday, August 20 at 7 PM', 800),
  ('8cadff66-3607-44ea-8e13-4fbf6cf488c6'::uuid, 'FORIVOF4A7WZLNZEMDZ6OBHS', 'TQ3YA2PH3FTCRKGOM25UI4CI', 'Child - Thursday, August 20 at 7 PM', 500),
  ('0b851179-1443-4a8a-ac65-db4038afeaee'::uuid, '5RMJFKZIMWRDPBJHDMFFJX4V', 'BQCDW4FCMG242KYGY4KNVUQU', 'Saturday, August 22 at 7 PM', 1000),
  ('1b90f019-462c-44f2-aff3-4f24084f629a'::uuid, 'V2BEVO7L2MYSAU56MN4RDAI2', 'CDNMN4BEA6WWSPNLD4HRVSI7', 'Adult ~ Sunday, August 23 at 12:30 PM', 800),
  ('1b90f019-462c-44f2-aff3-4f24084f629a'::uuid, 'V2BEVO7L2MYSAU56MN4RDAI2', 'WIEOSYMQQWOPWSXY6JYFKFJM', 'Adult - Sunday, August 23 at 12:30 PM', 800),
  ('1b90f019-462c-44f2-aff3-4f24084f629a'::uuid, 'V2BEVO7L2MYSAU56MN4RDAI2', 'XBRKHL7ZXM4AQCT4XWTXVA4J', 'Child ~ Sunday, August 23 at 12:30 PM', 500),
  ('1b90f019-462c-44f2-aff3-4f24084f629a'::uuid, 'V2BEVO7L2MYSAU56MN4RDAI2', 'MRQJFOV3YSIYODF6GWDVCZDZ', 'Child - Sunday, August 23 at 12:30 PM', 500),
  ('215b28be-73e4-4206-9f64-a4cc078f8dbc'::uuid, '5RMJFKZIMWRDPBJHDMFFJX4V', 'G7VAXZ4KISNUV7BOSLBPNQTS', 'Sunday, August 23 at 4 PM', 1000),
  ('c55ec253-b206-4959-a4e7-64b59cd8beda'::uuid, 'NRFWDZLEWBRZU32ZHRTNSX5P', 'XAXJYQ5QY5USMWARAA6MWROI', 'Sunday, August 23 at 7 PM', 800),
  ('f0188e17-0d14-41ce-8dce-4f2bd641a186'::uuid, '7CQU7L7QBS3CJQ43R7WA2W3S', 'VHFDTIKXNON2SQ7F6AZMNK2F', 'Adult - Wednesday, August 26 at 7 PM', 800),
  ('ffbd1946-22ba-4d91-a567-7ae5fd29ce17'::uuid, 'V2BEVO7L2MYSAU56MN4RDAI2', 'LU7V4FHXNANSUBMIXSZXX52J', 'Adult ~ Thursday, August 27 at 7 PM', 800),
  ('448383f3-db37-477a-b5da-17cf5354e304'::uuid, 'PTRTGPZR2QM53JKR7QQDLSQX', 'YOT2UNJG7HRUHIFDS7FD7I63', 'Thursday, September 3 at 7 PM', 800)
) AS v(showing_id, item_id, variation_id, variation_name, price_cents)
WHERE EXISTS (SELECT 1 FROM public.showings s WHERE s.id = v.showing_id)
ON CONFLICT DO NOTHING;

-- 2 ---------------------------------------------------------------------------
UPDATE public.square_sales_sync_state
   SET since = '2026-07-01T07:00:00Z'
 WHERE id AND since > '2026-07-01T07:00:00Z';
