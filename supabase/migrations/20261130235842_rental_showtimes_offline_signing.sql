-- Rentals: several showtimes per request, a requested ticket price, signing on
-- paper, and staff making the listing by hand (BRIEF-rental-will-call).
--
-- Tom, 2026-11-30:
-- - "the rental request does need to include the ability to request several
--   showing times, including on the same day." MBC's Nutcracker was 2 PM and
--   5 PM on one day; the request could hold one start time.
-- - Staff and renters sign contracts on paper, not through e-signing (1 of 19
--   production rentals was ever e-signed), so "executed" needs a manual mark.
-- - A ticketed rental's listing must not be priced at $0.

-- What the renter asked for: the times the audience comes, [{date, time}].
-- proposed_date / event_start_time stay as the first of them, for everything
-- that already reads those (the contract, the admin card, the invoice).
ALTER TABLE public.rental_requests
  ADD COLUMN IF NOT EXISTS showtimes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ticket_price numeric(10,2),
  ADD COLUMN IF NOT EXISTS signed_offline boolean NOT NULL DEFAULT false;

ALTER TABLE public.rental_requests
  DROP CONSTRAINT IF EXISTS rental_requests_showtimes_array,
  ADD CONSTRAINT rental_requests_showtimes_array CHECK (jsonb_typeof(showtimes) = 'array' AND jsonb_array_length(showtimes) <= 30),
  DROP CONSTRAINT IF EXISTS rental_requests_ticket_price_nonneg,
  ADD CONSTRAINT rental_requests_ticket_price_nonneg CHECK (ticket_price IS NULL OR ticket_price >= 0);

COMMENT ON COLUMN public.rental_requests.showtimes IS
  'Requested showtimes, [{"date":"YYYY-MM-DD","time":"HH:MM"}], several per day allowed. The audience''s times, not the contract Term (staff prep to clean-up), which staff set on the contract.';
COMMENT ON COLUMN public.rental_requests.ticket_price IS
  'Ticket price the renter expects to charge, for a ticketed rental. The unlisted listing''s showings start at this price; matching a Square variation replaces it with Square''s.';
COMMENT ON COLUMN public.rental_requests.signed_offline IS
  'Signed on paper and marked signed by staff (mark_contract_signed_offline). No signed PDF or digital signature exists for /verify.';

-- The showtimes a rental record describes, as instants at the venue.
-- Requested showtimes when there are any; otherwise the older single-time
-- shape: one showing a day from proposed_date to end_date, capped at two weeks.
CREATE OR REPLACE FUNCTION public.rental_showtimes(r public.rental_requests)
RETURNS timestamptz[]
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN jsonb_array_length(coalesce(r.showtimes, '[]'::jsonb)) > 0 THEN (
      SELECT array_agg(DISTINCT (((st->>'date')::date + btrim(st->>'time')::time) AT TIME ZONE 'America/Los_Angeles'))
        FROM jsonb_array_elements(r.showtimes) st
       WHERE coalesce(st->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$'
         AND coalesce(st->>'time', '') ~ '^\s*\d{1,2}:\d{2}(:\d{2})?\s*$'
    )
    WHEN r.proposed_date IS NOT NULL AND coalesce(r.event_start_time, '') ~ '^\s*\d{1,2}:\d{2}(:\d{2})?\s*$' THEN (
      SELECT array_agg((d::date + btrim(r.event_start_time)::time) AT TIME ZONE 'America/Los_Angeles' ORDER BY d)
        FROM generate_series(
          r.proposed_date::timestamp,
          least(greatest(coalesce(r.end_date, r.proposed_date), r.proposed_date), r.proposed_date + 13)::timestamp,
          interval '1 day') d
    )
  END
$$;

CREATE OR REPLACE FUNCTION public.create_rental_listing(r public.rental_requests)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_venue uuid;
BEGIN
  IF r.linked_event_id IS NOT NULL THEN
    RETURN r.linked_event_id;
  END IF;
  IF r.venue_area = 'marquee' THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_venue
    FROM venues
   WHERE is_active
     AND CASE WHEN r.venue_area LIKE 'backstage%' THEN name ILIKE 'backstage%' ELSE name ILIKE 'main%' END
   ORDER BY total_seats DESC
   LIMIT 1;

  RETURN create_unlisted_listing(
    r.event_title,
    r.event_description,
    'community_event',
    coalesce(r.is_ticketed, false),
    v_venue,
    rental_showtimes(r),
    coalesce(r.ticket_price, 0)
  );
END;
$$;

COMMENT ON FUNCTION public.create_rental_listing(public.rental_requests) IS
  'The unlisted listing a rental record describes: its requested showtimes (rental_showtimes), the room from venue_area, ticketed at the requested ticket_price or info-only. Returns the existing linked_event_id if there is one; NULL for a marquee booking.';

-- Signed on paper. Admin only, as e-signing is (sign-contract requires admin).
-- Refuses a contract that is already signed: an e-signature is the stronger
-- record and must not be overwritten by a mark. The signing trigger makes the
-- listing, exactly as it does for an e-signature.
CREATE OR REPLACE FUNCTION public.mark_contract_signed_offline(
  p_request_id uuid,
  p_signed_on date,
  p_signer_name text,
  p_signer_title text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row rental_requests;
BEGIN
  IF NOT has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only an admin can mark a contract signed' USING ERRCODE = '42501';
  END IF;
  IF coalesce(btrim(p_signer_name), '') = '' THEN
    RAISE EXCEPTION 'Who signed it?' USING ERRCODE = 'PT422';
  END IF;
  IF p_signed_on IS NULL OR p_signed_on > (now() AT TIME ZONE 'America/Los_Angeles')::date THEN
    RAISE EXCEPTION 'The signing date must be today or earlier' USING ERRCODE = 'PT422';
  END IF;

  SELECT * INTO v_row FROM rental_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No such rental request' USING ERRCODE = 'P0002';
  END IF;
  IF v_row.contract_status = 'signed' OR v_row.signed_at IS NOT NULL THEN
    RAISE EXCEPTION 'This contract is already signed' USING ERRCODE = 'PT409';
  END IF;

  UPDATE rental_requests
     SET contract_status = 'signed',
         -- Noon at the venue on the day: a date, not an instant, was given.
         signed_at = (p_signed_on + time '12:00') AT TIME ZONE 'America/Los_Angeles',
         signed_by = auth.uid(),
         signed_by_name = btrim(p_signer_name),
         signed_by_title = nullif(btrim(coalesce(p_signer_title, '')), ''),
         signed_offline = true
   WHERE id = p_request_id
   RETURNING * INTO v_row;

  RETURN v_row.linked_event_id;
END;
$$;

-- The listing, made now, by a person: before signing, or for a rental whose
-- listing failed. Admin only. Idempotent: returns the existing one.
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
  IF v_row.venue_area = 'marquee' THEN
    RAISE EXCEPTION 'A marquee booking has no listing' USING ERRCODE = 'PT422';
  END IF;
  v_event := create_rental_listing(v_row);
  UPDATE rental_requests SET linked_event_id = v_event WHERE id = p_request_id;
  RETURN v_event;
END;
$$;

REVOKE ALL ON FUNCTION public.rental_showtimes(public.rental_requests) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_contract_signed_offline(uuid, date, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_listing_for_rental(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rental_showtimes(public.rental_requests) TO service_role;
-- authenticated may call; the functions check has_role(admin) themselves,
-- because authenticated is not staff (CLAUDE.md).
GRANT EXECUTE ON FUNCTION public.mark_contract_signed_offline(uuid, date, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_listing_for_rental(uuid) TO authenticated, service_role;

-- The contract page's projection gains what it now prints from: the renter's
-- arrival and departure (the Term's default; the Term runs from prep to
-- clean-up, which the showtimes are not), the showtimes, and whether the
-- signing was on paper. All four are the renter's own answers or their
-- contract's state, so the link-holder may see them. Return type changes, so
-- drop and recreate (as 20261006225935 did).
DROP FUNCTION IF EXISTS public.get_rental_request_by_token(text);

CREATE FUNCTION public.get_rental_request_by_token(p_token text)
RETURNS TABLE (
  id uuid,
  event_title text,
  event_description text,
  organization_name text,
  applicant_name text,
  email text,
  proposed_date date,
  end_date date,
  event_start_time text,
  event_end_time text,
  wants_beer_wine boolean,
  created_at timestamptz,
  contract_data jsonb,
  signed_at timestamptz,
  signed_by_name text,
  arrival_time text,
  departure_time text,
  showtimes jsonb,
  signed_offline boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.event_title, r.event_description, r.organization_name,
         r.applicant_name, r.email, r.proposed_date, r.end_date,
         r.event_start_time, r.event_end_time, r.wants_beer_wine, r.created_at,
         r.contract_data, r.signed_at, r.signed_by_name,
         r.arrival_time, r.departure_time, r.showtimes, r.signed_offline
  FROM public.rental_requests r
  WHERE r.invite_token = p_token
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_rental_request_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rental_request_by_token(text) TO anon, authenticated, service_role;
