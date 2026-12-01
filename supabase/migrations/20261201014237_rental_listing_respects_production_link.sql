-- A rental linked to a film or live performance does not also get a listing.
-- docs/briefs/BRIEF-host-magic-link-view.md ("Dashboard details and the contract")
--
-- 20261105073034 lets a rental request name the production it became (one of
-- linked_event_id / linked_live_performance_id / linked_movie_id, CHECK
-- rental_requests_one_linked_production), set from Admin → Hosts.
-- 20261130231102 and 20261130235842 made signing create the rental's own
-- unlisted event and write linked_event_id, skipping only when that column is
-- already set. A request already linked to a film or live performance would
-- then gain an event link too, the CHECK would refuse the row, and the
-- signature itself would fail. The signature is the legal record and must
-- never be blocked by a convenience, so:
--
-- 1. the signing trigger makes no listing when any production is linked;
-- 2. create_listing_for_rental refuses, saying why, instead of a CHECK error.
--
-- Bodies are 20261130231102 / 20261130235842's with the one added condition.

CREATE OR REPLACE FUNCTION public.rental_signed_creates_listing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.contract_status = 'signed'
     AND OLD.contract_status IS DISTINCT FROM 'signed'
     AND num_nonnulls(NEW.linked_event_id, NEW.linked_live_performance_id, NEW.linked_movie_id) = 0 THEN
    BEGIN
      NEW.linked_event_id := create_rental_listing(NEW);
    EXCEPTION WHEN others THEN
      RAISE WARNING 'Rental % was signed, but its listing was not created: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_listing_for_rental(p_request_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row rental_requests;
  v_event uuid;
BEGIN
  IF NOT has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only an admin can create a rental listing' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_row FROM rental_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No such rental request' USING ERRCODE = 'P0002';
  END IF;
  IF v_row.linked_event_id IS NOT NULL THEN
    RETURN v_row.linked_event_id;
  END IF;
  IF v_row.linked_live_performance_id IS NOT NULL OR v_row.linked_movie_id IS NOT NULL THEN
    RAISE EXCEPTION 'This rental is already linked to a production (Admin → Hosts); unlink it there first'
      USING ERRCODE = 'PT409';
  END IF;
  IF v_row.venue_area = 'marquee' THEN
    RAISE EXCEPTION 'A marquee booking has no listing' USING ERRCODE = 'PT422';
  END IF;
  v_event := create_rental_listing(v_row);
  UPDATE rental_requests SET linked_event_id = v_event WHERE id = p_request_id;
  RETURN v_event;
END;
$$;

-- CREATE OR REPLACE keeps existing grants; restated so this file stands alone.
REVOKE ALL ON FUNCTION public.rental_signed_creates_listing() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_listing_for_rental(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_listing_for_rental(uuid) TO authenticated, service_role;
