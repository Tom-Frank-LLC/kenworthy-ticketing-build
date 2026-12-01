-- A rental whose renter sells its own tickets gets an EXTERNAL listing, not a
-- Kenworthy-ticketed one (BRIEF-rental-will-call).
--
-- 20261130231102 made every ticketed rental's listing `ticket_type =
-- 'ticketed'`. That put a buyable showing behind a direct /showing/:id link
-- for MBC's Nutcracker, which Kenworthy does not sell: MBC sells it through
-- its own Square payment links. Tom, 2026-11-30: it should be what an
-- externally ticketed event has been since #329 (Sept 2026), where
-- price_ticket_order refuses every sale, online and at the counter, with
-- "Tickets for this showing are not sold here." No new block is needed; the
-- listing was given the wrong mode.
--
-- So the mode comes from who sells the tickets:
--   is_ticketed AND needs_digital_ticketing   -> 'ticketed'  (sold by Kenworthy)
--   is_ticketed, renter sells                 -> 'info_only' (external), ticketed entry
--   not ticketed                              -> 'info_only', walk-in showings
-- Payment-link buyers still reach the door list: square-link-sync writes
-- their rows directly, and neither it, Presales nor enforce_ticket_pricing's
-- square_link branch looks at ticket_type.

DROP FUNCTION IF EXISTS public.create_unlisted_listing(text, text, public.live_event_type, boolean, uuid, timestamptz[], numeric);

CREATE FUNCTION public.create_unlisted_listing(
  p_title text,
  p_description text,
  p_subcategory public.live_event_type,
  p_ticketed boolean,
  p_venue_id uuid,
  p_start_times timestamptz[],
  p_ticket_price numeric DEFAULT 0,
  p_sold_here boolean DEFAULT false
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event uuid;
  v_seats integer;
  v_start timestamptz;
  v_sold_here boolean := p_ticketed AND p_sold_here;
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
  -- Only a rental Kenworthy sells for is 'ticketed'; everything else is
  -- info_only, which price_ticket_order refuses to sell anywhere.
  INSERT INTO events (title, description, subcategory, ticket_type, is_active, is_featured)
  VALUES (
    btrim(p_title),
    nullif(btrim(coalesce(p_description, '')), ''),
    p_subcategory,
    CASE WHEN v_sold_here THEN 'ticketed' ELSE 'info_only' END::public.event_ticket_type,
    false,
    false
  )
  RETURNING id INTO v_event;

  -- Active showings: the POS, Presales and the scanner select on these.
  -- Capacity is the room's. A ticketed rental (sold here or elsewhere) has
  -- ticketed entry; a non-ticketed one is walk-in. The price matters only
  -- when sold here.
  FOR v_start IN SELECT DISTINCT s FROM unnest(coalesce(p_start_times, '{}'::timestamptz[])) s ORDER BY s LOOP
    INSERT INTO showings (
      event_id, venue_id, start_time, ticket_price, total_seats,
      is_active, is_featured, no_ticket_required, requires_seat_selection
    ) VALUES (
      v_event, p_venue_id, v_start,
      CASE WHEN v_sold_here THEN greatest(coalesce(p_ticket_price, 0), 0) ELSE 0 END,
      coalesce(v_seats, 200),
      true, false, NOT p_ticketed, false
    );
  END LOOP;

  RETURN v_event;
END;
$$;

COMMENT ON FUNCTION public.create_unlisted_listing(text, text, public.live_event_type, boolean, uuid, timestamptz[], numeric, boolean) IS
  'An unlisted listing: an inactive event (hidden from the public site, calendar, feed and sitemap) with active showings (POS, Presales, scanner). Ticketed by Kenworthy only when p_sold_here; otherwise info_only, which no channel can sell. BRIEF-rental-will-call.';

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
    coalesce(r.ticket_price, 0),
    -- "Use Kenworthy's digital platform for selling tickets" on the request.
    coalesce(r.needs_digital_ticketing, false)
  );
END;
$$;

COMMENT ON FUNCTION public.create_rental_listing(public.rental_requests) IS
  'The unlisted listing a rental record describes: its requested showtimes, the room from venue_area; ticketed by Kenworthy only when the renter asked for Kenworthy''s digital ticketing, otherwise external (info_only). Returns the existing linked_event_id if there is one; NULL for a marquee booking.';

REVOKE ALL ON FUNCTION public.create_unlisted_listing(text, text, public.live_event_type, boolean, uuid, timestamptz[], numeric, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_unlisted_listing(text, text, public.live_event_type, boolean, uuid, timestamptz[], numeric, boolean) TO service_role;
