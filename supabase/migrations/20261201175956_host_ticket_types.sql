-- Tickets sold by type, for the host dashboard.
--
-- Renters ask for the total and for how many of each kind sold (Adult, Child,
-- Premium, ...). host_ticket_counts() gives the total; this gives the split,
-- with the same rows and the same guard so the two always add up:
--   - confirmed tickets only, comps excluded (they are counted separately);
--   - staff, or a host who may read that showing (can_host_read_showing, which
--     admits the host's emailed-code aal1 session). Read-only.
--
-- The type is the ticket's price tier (showing_price_tiers.tier_name). Two
-- kinds of sale have no tier, and are named for what they are instead:
--   - Square payment-link sales (square-link-sync): Square sells one variation
--     per showing, so there is no type to report;
--   - tickets sold before the showing had tiers, or as a film-pass admission.
-- A discount (discounts.label copied onto the ticket, e.g. "30% off") is kept
-- as its own column, so "General Admission" and "General Admission, 30% off"
-- can be shown together or apart.

CREATE OR REPLACE FUNCTION public.host_ticket_types(p_showing_ids uuid[])
RETURNS TABLE(showing_id uuid, ticket_type text, discount_label text, sold bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT t.showing_id,
         COALESCE(
           pt.tier_name,
           CASE t.payment_method
             WHEN 'square_link' THEN 'Payment link'
             WHEN 'film_pass'   THEN 'Film pass'
             ELSE 'No ticket type'
           END
         ) AS ticket_type,
         t.discount_label,
         count(*) AS sold
    FROM public.tickets t
    LEFT JOIN public.showing_price_tiers pt ON pt.id = t.tier_id
   WHERE t.showing_id = ANY (p_showing_ids)
     AND t.status = 'confirmed'
     AND t.payment_method IS DISTINCT FROM 'comp'
     AND ((SELECT public.has_role(auth.uid(), 'staff'::app_role))
          OR public.can_host_read_showing(auth.uid(), t.showing_id))
   GROUP BY 1, 2, 3
$$;

COMMENT ON FUNCTION public.host_ticket_types(uuid[]) IS
  'Confirmed, non-comp tickets per showing by ticket type (price tier name; "Payment link", "Film pass" or "No ticket type" when untiered) and discount label. Same rows and guard as host_ticket_counts, so the types sum to its "sold". Read-only; staff or the host of the showing.';

REVOKE ALL ON FUNCTION public.host_ticket_types(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.host_ticket_types(uuid[]) TO authenticated, service_role;
