-- The report category and bucket rules, one set of cases for both copies of them:
--   SQL: public.square_report_category / square_report_bucket (migration 20261207180130)
--   TS:  typedInCategory / bucketFor in supabase/functions/_shared/square-reporting.ts
--
-- Read-only. Against a linked database it returns 0 rows when SQL agrees:
--   supabase db query --linked -f supabase/tests/report_bucket/check.sql
-- The Deno test square_report_vectors_test.ts parses the VALUES below (one case
-- per line, in this exact shape) and runs the TS rules on them, so a change to
-- either side that the other lacks fails one of the two.
--
-- (square category or NULL, item name or NULL, expected category, expected bucket)
WITH cases(category, item, want_category, want_bucket) AS (VALUES
  ('6 Film Tickets', 'Hamnet 7 PM', '6 Film Tickets', 'tickets'),
  ('6 METLive Tickets', NULL, '6 METLive Tickets', 'tickets'),
  ('6 Live Event Tickets', 'Fall Fundraiser: ULTIMATE MOVIE TRIVIA', '6 Live Event Tickets', 'tickets'),
  ('6 NT Live Tickets', NULL, '6 NT Live Tickets', 'tickets'),
  ('6 Rental Tickets', NULL, '6 Rental Tickets', 'tickets'),
  ('6 Redeem', 'Kenworthy Film Pass Redeemed', '6 Redeem', 'other'),
  ('6 Redeemed Passes', NULL, '6 Redeemed Passes', 'other'),
  ('6 Film Ticket Sale', NULL, '6 Film Ticket Sale', 'tickets'),
  ('1 Combos', NULL, '1 Combos', 'concessions'),
  ('2 Candy', NULL, '2 Candy', 'concessions'),
  ('3 Bottles', NULL, '3 Bottles', 'concessions'),
  ('3 Soda', NULL, '3 Soda', 'concessions'),
  ('4 Beer', NULL, '4 Beer', 'concessions'),
  ('4 Wine', NULL, '4 Wine', 'concessions'),
  ('4 Cocktails & Wine', NULL, '4 Cocktails & Wine', 'concessions'),
  ('4 Cider', NULL, '4 Cider', 'concessions'),
  ('5 Popcorn', NULL, '5 Popcorn', 'concessions'),
  ('Cafe', NULL, 'Cafe', 'concessions'),
  ('Cocktails', NULL, 'Cocktails', 'concessions'),
  ('Concessions', NULL, 'Concessions', 'concessions'),
  ('9 Film Passes', NULL, '9 Film Passes', 'passes'),
  ('9 Gift Passes', NULL, '9 Gift Passes', 'passes'),
  ('Silent Film Fest Pass', NULL, 'Silent Film Fest Pass', 'passes'),
  ('Theater Rental', NULL, 'Theater Rental', 'rentals'),
  ('Marquee Rental', NULL, 'Marquee Rental', 'rentals'),
  ('Film Licensing Fees', NULL, 'Film Licensing Fees', 'rentals'),
  ('Poster Print', NULL, 'Poster Print', 'rentals'),
  ('Equipment rental', NULL, 'Equipment rental', 'rentals'),
  ('7 Merch', NULL, '7 Merch', 'other'),
  ('Film Sponsorship', NULL, 'Film Sponsorship', 'other'),
  ('Donations', NULL, 'Donations', 'other'),
  ('Renter Donations', NULL, 'Renter Donations', 'other'),
  ('Fees Charged to Renters', NULL, 'Fees Charged to Renters', 'other'),
  ('Passover Seder', NULL, 'Passover Seder', 'other'),
  (NULL, 'Rehearsal Hours', 'Uncategorized', 'other'),
  (NULL, NULL, 'Uncategorized', 'other'),
  (NULL, 'Fall Fundraiser Ticket', 'Fall Fundraiser', 'other'),
  (NULL, 'Fall Fundraiser Tickets - 1/2 Table', 'Fall Fundraiser', 'other'),
  (NULL, 'fall fundraising raffle', 'Fall Fundraiser', 'other'),
  (NULL, 'Spring Gala', 'Uncategorized', 'other')
)
SELECT c.*, public.square_report_category(c.category, c.item) AS got_category,
       public.square_report_bucket(public.square_report_category(c.category, c.item)) AS got_bucket
FROM cases c
WHERE public.square_report_category(c.category, c.item) IS DISTINCT FROM c.want_category
   OR public.square_report_bucket(public.square_report_category(c.category, c.item)) IS DISTINCT FROM c.want_bucket;
