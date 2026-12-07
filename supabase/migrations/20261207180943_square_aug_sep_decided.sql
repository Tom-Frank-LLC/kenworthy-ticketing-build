-- Aug–Sep linking, part 2: the three items Tom decided (7 Dec 2026).
-- Follows 20261207180407_square_aug_sep_linking.sql; FINDINGS-square-sales-mirror
-- §5 and docs/data/square-aug-sep-linking.csv.
--
-- 1. Hadestown: The Musical played Saturday 22 Aug 2026 at 12:30 PM, sold in
--    Square on three variations, but the platform never had the showing. Create
--    it, modelled on the Sunday 23 Aug 12:30 PM showing (1b90f019…): same film,
--    venue, $8 price, 265 seats, no tiers, active like its siblings. It is in the
--    past, so nothing can sell it (price_ticket_order refuses a past showing);
--    showings carry no not-past insert check, that lives on tickets. Fixed id,
--    so the migration is idempotent, and only where the film exists (a no-op on
--    staging). Then map its three variations.
-- 2. "Hadestown ticket / Regular" (register, no date): Tom agreed the 27 Aug
--    7 PM showing. 25 of its 27 sold at that show's door; 2 sold on 30 Aug.
-- 3. "Pcfr It Follows": the 21 Oct 7 PM It Follows showing (sold during it).
--
-- tier_name 'legacy-square:<variation id>' as in part 1. ON CONFLICT DO NOTHING.
-- The re-read point set in part 1 (1 July) already covers all of these orders.

-- 1 ---------------------------------------------------------------------------
INSERT INTO public.showings (id, movie_id, venue_id, start_time, ticket_price, total_seats, is_active, max_tickets_per_buyer)
SELECT 'c8bdfa4b-bec1-42fe-b46c-f4080ad13c65'::uuid, m.id, '31bb1d91-f08e-4f05-8b7c-aff4a6a91ae9'::uuid,
       '2026-08-22T19:30:00Z'::timestamptz, 8.00, 265, true, 20
FROM public.movies m
WHERE m.id = 'c05e9ed6-ee49-4611-baaa-05c30875db88'
  AND EXISTS (SELECT 1 FROM public.venues v WHERE v.id = '31bb1d91-f08e-4f05-8b7c-aff4a6a91ae9')
ON CONFLICT (id) DO NOTHING;

-- 1–3 -------------------------------------------------------------------------
INSERT INTO public.showing_square_variations
  (showing_id, tier_name, square_item_id, square_variation_id, variation_name, price_cents)
SELECT v.showing_id, 'legacy-square:' || v.variation_id, v.item_id, v.variation_id, v.variation_name, v.price_cents
FROM (VALUES
  ('c8bdfa4b-bec1-42fe-b46c-f4080ad13c65'::uuid, 'V2BEVO7L2MYSAU56MN4RDAI2', '4TDS6NTTVUTQTJYN6YX67XMQ', 'Adult - Saturday, August 22 at 12:30 PM', 800),
  ('c8bdfa4b-bec1-42fe-b46c-f4080ad13c65'::uuid, 'V2BEVO7L2MYSAU56MN4RDAI2', '3DYDOS7YIE6X7KQ7AY4MAM4O', 'Child - Saturday, August 22 at 12:30 PM', 500),
  ('c8bdfa4b-bec1-42fe-b46c-f4080ad13c65'::uuid, 'V2BEVO7L2MYSAU56MN4RDAI2', 'KZ7LWZ4GQ3JBQHBP2IXA6VHX', 'Child ~ Saturday, August 22 at 12:30 PM', 500),
  ('ffbd1946-22ba-4d91-a567-7ae5fd29ce17'::uuid, 'OHFE3UN5B64LZJNDUTMEIAGC', 'IFE6OY2SGRDDNQVYIRSB4Y5N', 'Regular', 800),
  ('cece61cf-9901-4f7c-992b-f3b409e40709'::uuid, '4VAIPRQSPTY2Z4GJ3MCFMF7B', 'IA3A55OG2XCEO3B2UC2R2WJY', 'Regular', 800)
) AS v(showing_id, item_id, variation_id, variation_name, price_cents)
WHERE EXISTS (SELECT 1 FROM public.showings s WHERE s.id = v.showing_id)
ON CONFLICT DO NOTHING;
