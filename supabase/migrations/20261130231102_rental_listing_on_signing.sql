-- A signed rental creates its own unlisted listing (BRIEF-rental-will-call, part 1).
--
-- Every rental gets a listing, ticketed or not (Tom, 2026-11-30), so the door,
-- POS Presales and the staff schedule all see the booking. "Unlisted" is an
-- INACTIVE event with ACTIVE showings, which was measured rather than assumed:
--   - the public feed drops a showing whose production is inactive
--     (embeddedProduction, src/hooks/useFeed.ts);
--   - anon RLS on events hides the event, so the Worker sitemap's
--     hasVisibleProduction drops its showings too;
--   - POS and Presales select on showings.is_active, and staff read inactive
--     events.
-- So there is no new flag. Making a listing public later is the existing
-- Active switch on the event.
--
-- Two functions, so the automatic path and a hand-made listing (MBC's
-- Nutcracker, which has no rental record) are the same code:
--   create_unlisted_listing(...)    the listing itself;
--   create_rental_listing(rental)   what a rental record says that listing is.
-- A BEFORE UPDATE trigger calls the second when contract_status becomes
-- 'signed', and writes rental_requests.linked_event_id in the same row update.

CREATE OR REPLACE FUNCTION public.create_unlisted_listing(
  p_title text,
  p_description text,
  p_subcategory public.live_event_type,
  p_ticketed boolean,
  p_venue_id uuid,
  p_start_times timestamptz[],
  p_ticket_price numeric DEFAULT 0
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event uuid;
  v_seats integer;
  v_start timestamptz;
BEGIN
  IF coalesce(btrim(p_title), '') = '' THEN
    RAISE EXCEPTION 'A listing needs a title' USING ERRCODE = 'PT422';
  END IF;
  IF p_venue_id IS NOT NULL THEN
    SELECT total_seats INTO v_seats FROM venues WHERE id = p_venue_id;
    IF v_seats IS NULL THEN
      RAISE EXCEPTION 'No venue %', p_venue_id USING ERRCODE = 'PT422';
    END IF;
  END IF;

  -- Inactive: off the site, the calendar, the feed and the sitemap.
  -- Not ticketed: info_only, so nothing anywhere offers it for sale.
  INSERT INTO events (title, description, subcategory, ticket_type, is_active, is_featured)
  VALUES (
    btrim(p_title),
    nullif(btrim(coalesce(p_description, '')), ''),
    p_subcategory,
    CASE WHEN p_ticketed THEN 'ticketed' ELSE 'info_only' END::public.event_ticket_type,
    false,
    false
  )
  RETURNING id INTO v_event;

  -- Active showings: the POS, Presales and the scanner select on these.
  -- Capacity is the room's, as ShowingForm sets it on create (the column's
  -- default of 200 is not this building). General admission: a rental's own
  -- ticketing has no seat map to sell from.
  FOR v_start IN SELECT DISTINCT s FROM unnest(coalesce(p_start_times, '{}'::timestamptz[])) s ORDER BY s LOOP
    INSERT INTO showings (
      event_id, venue_id, start_time, ticket_price, total_seats,
      is_active, is_featured, no_ticket_required, requires_seat_selection
    ) VALUES (
      v_event, p_venue_id, v_start,
      CASE WHEN p_ticketed THEN greatest(coalesce(p_ticket_price, 0), 0) ELSE 0 END,
      coalesce(v_seats, 200),
      true, false, NOT p_ticketed, false
    );
  END LOOP;

  RETURN v_event;
END;
$$;

COMMENT ON FUNCTION public.create_unlisted_listing(text, text, public.live_event_type, boolean, uuid, timestamptz[], numeric) IS
  'An unlisted listing: an inactive event (hidden from the public site, calendar, feed and sitemap) with active showings (sold at the POS, shown in Presales, scanned at the door). BRIEF-rental-will-call.';

-- What a rental record says its listing is.
--
-- The showings come from the REQUEST's date and start time, not the contract
-- Term: the Term runs from staff prep to clean-up (RentalContract.tsx), so its
-- start is when the building opens for the renter, not when the audience is
-- let in. A run (proposed_date..end_date) gets one showing a day, capped at
-- two weeks. A request with no usable date or time gets the event with no
-- showings, for staff to complete. A marquee booking is not an event and gets
-- nothing.
CREATE OR REPLACE FUNCTION public.create_rental_listing(r public.rental_requests)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_venue uuid;
  v_times timestamptz[];
  v_time time;
  v_last date;
BEGIN
  IF r.linked_event_id IS NOT NULL THEN
    RETURN r.linked_event_id;
  END IF;
  IF r.venue_area = 'marquee' THEN
    RETURN NULL;
  END IF;

  -- venue_area is the request form's room choice; venues are named rooms.
  SELECT id INTO v_venue
    FROM venues
   WHERE is_active
     AND CASE WHEN r.venue_area LIKE 'backstage%' THEN name ILIKE 'backstage%' ELSE name ILIKE 'main%' END
   ORDER BY total_seats DESC
   LIMIT 1;

  IF r.proposed_date IS NOT NULL AND coalesce(r.event_start_time, '') ~ '^\s*\d{1,2}:\d{2}(:\d{2})?\s*$' THEN
    v_time := btrim(r.event_start_time)::time;
    v_last := least(greatest(coalesce(r.end_date, r.proposed_date), r.proposed_date), r.proposed_date + 13);
    -- A wall-clock time at the venue, not in the database's zone.
    SELECT array_agg((d::date + v_time) AT TIME ZONE 'America/Los_Angeles' ORDER BY d)
      INTO v_times
      FROM generate_series(r.proposed_date::timestamp, v_last::timestamp, interval '1 day') d;
  END IF;

  RETURN create_unlisted_listing(
    r.event_title,
    r.event_description,
    'community_event',
    coalesce(r.is_ticketed, false),
    v_venue,
    v_times,
    0
  );
END;
$$;

COMMENT ON FUNCTION public.create_rental_listing(public.rental_requests) IS
  'The unlisted listing a rental record describes: request date and start time (not the contract Term), the room from venue_area, ticketed or info-only from is_ticketed. Returns the existing linked_event_id if there is one; NULL for a marquee booking.';

-- On signing. BEFORE, so linked_event_id lands in the same row update as the
-- signature, with no second UPDATE for the audit and snapshot triggers to see.
-- A listing that cannot be made never blocks the signing: the signature is the
-- legal record, the listing is a convenience staff can make by hand.
CREATE OR REPLACE FUNCTION public.rental_signed_creates_listing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.contract_status = 'signed'
     AND OLD.contract_status IS DISTINCT FROM 'signed'
     AND NEW.linked_event_id IS NULL THEN
    BEGIN
      NEW.linked_event_id := create_rental_listing(NEW);
    EXCEPTION WHEN others THEN
      RAISE WARNING 'Rental % was signed, but its listing was not created: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS rental_signed_creates_listing ON public.rental_requests;
CREATE TRIGGER rental_signed_creates_listing
  BEFORE UPDATE OF contract_status ON public.rental_requests
  FOR EACH ROW EXECUTE FUNCTION public.rental_signed_creates_listing();

-- Server-side only. Supabase grants EXECUTE on new public functions to anon
-- and authenticated by default, and authenticated is not staff (CLAUDE.md).
REVOKE ALL ON FUNCTION public.create_unlisted_listing(text, text, public.live_event_type, boolean, uuid, timestamptz[], numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_rental_listing(public.rental_requests) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rental_signed_creates_listing() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_unlisted_listing(text, text, public.live_event_type, boolean, uuid, timestamptz[], numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_rental_listing(public.rental_requests) TO service_role;
