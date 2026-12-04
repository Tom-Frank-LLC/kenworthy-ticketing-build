-- showing_ticket_type_counts() also returns each tier's ticket limit, so the
-- admin listing can say "Premium 56 of 50 · Sold out" on a show's row.
--
-- Dec 2026: the Celtic Christmas 4 PM Premium tier had 56 sold against a limit
-- of 50 (the limit was set after the 56 sold; enforce_showing_capacity only
-- checks new sales). Nothing on the back end said the tier was closed. The
-- public page and the POS already did, from showing_availability().
--
-- The return type changes, so the function is dropped and recreated (CREATE OR
-- REPLACE cannot add a column). Same body, same SECURITY INVOKER and grants as
-- 20261204091320. It now starts from the tiers rather than the tickets, so a
-- tier with nothing sold is listed (sold 0); max_tickets is NULL for no limit
-- and for "No type" rows.
DROP FUNCTION IF EXISTS public.showing_ticket_type_counts();

CREATE FUNCTION public.showing_ticket_type_counts()
RETURNS TABLE (showing_id uuid, tier_name text, display_order integer, max_tickets integer, sold bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  -- Every live tier, sold or not, so a tier closed at 0 before any sale still
  -- reads as sold out. A deactivated tier only where it sold something.
  SELECT pt.showing_id,
         pt.tier_name,
         pt.display_order,
         pt.max_tickets,
         count(t.id) AS sold
    FROM public.showing_price_tiers pt
    LEFT JOIN public.tickets t
      ON t.tier_id = pt.id AND t.status = 'confirmed'
   GROUP BY pt.id, pt.showing_id, pt.tier_name, pt.display_order, pt.max_tickets, pt.is_active
  HAVING pt.is_active OR count(t.id) > 0
  UNION ALL
  -- Confirmed tickets with no tier (sold before the showing had tiers, or on a
  -- showing that never had any).
  SELECT t.showing_id, NULL, NULL, NULL, count(*)
    FROM public.tickets t
   WHERE t.status = 'confirmed' AND t.tier_id IS NULL AND t.showing_id IS NOT NULL
   GROUP BY t.showing_id
$$;

COMMENT ON FUNCTION public.showing_ticket_type_counts() IS
  'Confirmed tickets per showing per ticket type (price tier name; NULL = no tier), with the tier''s max_tickets. SECURITY INVOKER, so tickets RLS decides what is counted.';

REVOKE ALL ON FUNCTION public.showing_ticket_type_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.showing_ticket_type_counts() TO authenticated, service_role;
