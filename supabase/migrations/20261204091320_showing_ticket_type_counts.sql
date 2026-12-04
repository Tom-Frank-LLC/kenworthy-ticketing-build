-- Confirmed tickets per showing, split by ticket type (price tier).
--
-- Staff could see "274 / 530" on a listing row but not how many of those were
-- Preferred Seating and how many General Admission, which is the number a
-- tiered show (the Grand Kyiv Ballet Nutcracker, Dec 2026) is managed by: the
-- Preferred block has a limit of its own. This returns that split, counted in
-- the database like showing_ticket_counts() and for the same reason: the
-- dashboard must not download every ticket to count them.
--
-- tier_name is NULL for a confirmed ticket with no tier. Those are real: a
-- ticket bought before the showing had tiers (five of the Nutcracker's 1 PM
-- seats were bought in Aug/Oct, and its tiers were created 9 Oct) keeps
-- tier_id NULL. The dashboard shows them as "No type" rather than guessing.
--
-- A tier removed after tickets were sold under it is deactivated, not deleted
-- (save_showing_price_tiers), so its name is still here to report.
--
-- SECURITY INVOKER, like showing_ticket_counts(): tickets RLS decides what is
-- counted, and the showing_price_tiers SELECT policy already lets staff read
-- inactive tiers. Anon is revoked.
CREATE OR REPLACE FUNCTION public.showing_ticket_type_counts()
RETURNS TABLE (showing_id uuid, tier_name text, display_order integer, sold bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT t.showing_id,
         pt.tier_name,
         pt.display_order,
         count(*) AS sold
    FROM public.tickets t
    LEFT JOIN public.showing_price_tiers pt ON pt.id = t.tier_id
   WHERE t.status = 'confirmed'
     AND t.showing_id IS NOT NULL
   GROUP BY t.showing_id, pt.tier_name, pt.display_order
$$;

COMMENT ON FUNCTION public.showing_ticket_type_counts() IS
  'Confirmed tickets per showing per ticket type (price tier name; NULL = no tier). SECURITY INVOKER, so tickets RLS decides what is counted.';

REVOKE ALL ON FUNCTION public.showing_ticket_type_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.showing_ticket_type_counts() TO authenticated, service_role;
