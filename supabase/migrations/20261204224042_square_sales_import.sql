-- Square-side ticket sales become tickets (BRIEF-square-sales-import).
--
-- The box office sells on Square's own register app, and Square Online and
-- dashboard payment links sell our showings' variations too. None of those
-- sales reached `tickets`, so sold counts, tier limits and capacity counted the
-- website only: on 4 Dec 2026 the Nutcracker 20 Dec 1 PM Preferred tier read 52
-- of a 56 limit while Square had sold 65. square-link-sync now imports them all.
--
-- 1. Two more payment methods beside square_link: square_online and square_pos.
--    enforce_ticket_pricing keeps Square's price for all three (body otherwise
--    the live production definition of 4 Dec 2026, checked identical to
--    20261130213405).
-- 2. An imported row is a sale that already happened, so enforce_showing_
--    capacity and enforce_showing_not_past let it through (live definitions,
--    one guard added at the top of each). The backfill to August needs the
--    second; an over-limit Square sale needs the first.
-- 3. square_ticket_returns: Square records an itemised refund as a separate
--    return order naming the original order and line, so the sync keeps what
--    it has seen to take the right people off whichever it reads first.
-- 4. square_sales_sync_state: where the incremental read is up to, and the last
--    run's summary (staff can read it).
-- 5. A schedule: every 5 minutes, pg_cron → pg_net → square-link-sync with the
--    service role key already in Vault for the catalog guard. Inert until that
--    guard is configured on the project, as it is in production.
-- 6. host_ticket_types names the new methods (live definition + two WHENs).

-- 1 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_ticket_pricing()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ticket_price numeric;
  v_seat_tier_id uuid;
  v_tax_rate numeric := 0.06;
  v_price_cents bigint;
BEGIN
  -- A comp is free, and a pass admission has already been paid for. Both record
  -- a zero-value, zero-tax ticket; neither is a sale at the door, and neither
  -- can carry a discount.
  IF NEW.payment_method IN ('comp', 'film_pass') THEN
    NEW.price := 0;
    NEW.list_price := 0;
    NEW.discount_amount := 0;
    NEW.discount_id := NULL;
    NEW.discount_label := NULL;
    NEW.tax_rate := 0;
    NEW.tax_amount := 0;
    NEW.total_price := 0;
    NEW.processing_fee := 0;
    NEW.status := 'confirmed';
    RETURN NEW;
  END IF;

  -- A ticket sold in Square: a payment link (BRIEF-rental-will-call), Square
  -- Online, or the Square register (BRIEF-square-sales-import). The
  -- sale happened in Square, at Square's price, before this row existed; the row
  -- only records who is coming. So the price is Square's, not ours: repricing
  -- it from showings.ticket_price would make our records disagree with money
  -- Square actually took. Only square-link-sync writes these, as service role,
  -- and it must name the Square payment and the line it came from — which no
  -- other path (create_ticket_order included) can supply.
  IF NEW.payment_method IN ('square_link', 'square_online', 'square_pos') THEN
    IF NEW.square_payment_id IS NULL OR NEW.square_import_ref IS NULL THEN
      RAISE EXCEPTION 'A ticket sold in Square needs its Square payment and line'
        USING ERRCODE = 'PT422';
    END IF;
    NEW.price := GREATEST(ROUND(COALESCE(NEW.price, 0), 2), 0);
    NEW.list_price := NEW.price;
    NEW.discount_amount := 0;
    NEW.discount_id := NULL;
    NEW.discount_label := NULL;
    NEW.tax_amount := GREATEST(ROUND(COALESCE(NEW.tax_amount, 0), 2), 0);
    NEW.total_price := NEW.price + NEW.tax_amount;
    NEW.processing_fee := 0;
    NEW.status := 'confirmed';
    RETURN NEW;
  END IF;

  IF NEW.seat_id IS NOT NULL THEN
    SELECT sst.tier_id INTO v_seat_tier_id
    FROM public.showing_seat_tiers sst
    JOIN public.seats s ON s.id = NEW.seat_id
    JOIN public.venue_seats vs
      ON vs.seat_row = s.seat_row
     AND vs.seat_number = s.seat_number
     AND COALESCE(vs.section,'') = COALESCE(s.section,'')
    WHERE sst.showing_id = NEW.showing_id
      AND sst.venue_seat_id = vs.id
    LIMIT 1;
    IF v_seat_tier_id IS NOT NULL THEN
      NEW.tier_id := v_seat_tier_id;
    END IF;
  END IF;

  IF NEW.tier_id IS NOT NULL THEN
    SELECT price INTO v_ticket_price
    FROM public.showing_price_tiers
    WHERE id = NEW.tier_id AND showing_id = NEW.showing_id;
    IF v_ticket_price IS NULL THEN
      RAISE EXCEPTION 'Invalid tier_id for this showing';
    END IF;
  ELSE
    SELECT ticket_price INTO v_ticket_price
    FROM public.showings WHERE id = NEW.showing_id;
    IF v_ticket_price IS NULL THEN
      RAISE EXCEPTION 'Invalid showing_id';
    END IF;
  END IF;

  NEW.list_price := v_ticket_price;

  -- A discount is only a claim here: no rule named, no discount; and never more
  -- than the ticket costs. Whether the rule is real, open, and met by this order
  -- is not knowable from one row — enforce_ticket_order_totals decides that.
  IF NEW.discount_id IS NULL OR NEW.discount_amount IS NULL OR NEW.discount_amount <= 0 THEN
    NEW.discount_id := NULL;
    NEW.discount_label := NULL;
    NEW.discount_amount := 0;
  ELSE
    NEW.discount_amount := LEAST(ROUND(NEW.discount_amount, 2), ROUND(v_ticket_price, 2));
  END IF;

  NEW.price := v_ticket_price - NEW.discount_amount;
  NEW.tax_rate := v_tax_rate;

  -- This row's share of its order's tax, within a cent of its own 6% — of the
  -- NET price. See 20260921200433 for why this is a bound and not a derivation.
  v_price_cents := ROUND(NEW.price * 100);
  IF NEW.tax_amount IS NULL
     OR ABS(NEW.tax_amount * 100 - v_price_cents * v_tax_rate) > 1 THEN
    NEW.tax_amount := ROUND(public.order_tax_cents(v_price_cents) / 100.0, 2);
  ELSE
    NEW.tax_amount := ROUND(NEW.tax_amount, 2);
  END IF;
  NEW.total_price := ROUND(NEW.price, 2) + NEW.tax_amount;

  -- processing_fee is buyer-paid pass-through; the checkout function computes
  -- it server-side. Negative or absent means none.
  IF NEW.processing_fee IS NULL OR NEW.processing_fee < 0 THEN
    NEW.processing_fee := 0;
  END IF;

  -- A ticket awaiting its charge stays pending; anything else is confirmed on
  -- insert exactly as before.
  IF NEW.status IS DISTINCT FROM 'pending' THEN
    NEW.status := 'confirmed';
  END IF;

  RETURN NEW;
END;
$function$;

-- 2 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_showing_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_total_seats integer;
  v_held integer;
  v_tier_name text;
  v_tier_max integer;
  v_tier_held integer;
BEGIN
  -- A sale Square already made (square-link-sync, BRIEF-square-sales-import):
  -- the money is taken and the person is coming, so a limit, a full house or
  -- a past showing cannot un-sell it. Refusing the row would only hide a paid
  -- buyer from the door and the count from every limit after it. Only the
  -- service role can insert tickets at all (no INSERT policy), and
  -- enforce_ticket_pricing requires these rows to name their Square payment
  -- and line.
  IF NEW.square_import_ref IS NOT NULL
     AND NEW.payment_method IN ('square_link', 'square_online', 'square_pos') THEN
    RETURN NEW;
  END IF;
  -- Assigned seating is already bounded, twice over: a seat map has a finite
  -- number of seats, and UNIQUE(showing_id, seat_id) makes selling one of them
  -- twice impossible. Counting assigned sales against total_seats here would
  -- actively break those showings — showings.total_seats defaults to 200 while
  -- the Main Theater has 265 seats, so seats 201-265 would become unsellable on
  -- any showing whose capacity was never edited. GA is the case with no
  -- structural ceiling, and so the only case needing one imposed. The same
  -- holds for a tier: a seated tier owns its seats on the map.
  IF NEW.seat_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- A ticket that is not held occupies nothing. This reads NEW.status after
  -- enforce_ticket_pricing has finalised it — see the trigger name below.
  IF NEW.status NOT IN ('confirmed', 'pending') THEN
    RETURN NEW;
  END IF;

  -- Lock the showing row. This is the entire reason the check lives here:
  -- concurrent orders for the last seat serialise on this line, so the count
  -- below cannot be invalidated by another transaction before the insert lands.
  -- It serialises the tier count too: a tier belongs to one showing (the
  -- showing_id match below), so every ticket against it takes this same lock.
  SELECT s.total_seats INTO v_total_seats
  FROM public.showings s
  WHERE s.id = NEW.showing_id
  FOR UPDATE;

  -- The tier's own limit. Checked before the showing's, so that when both are
  -- exhausted the buyer is told the more specific thing ("Preferred Seating is
  -- sold out") and can still pick General Admission. A tier of a different
  -- showing matches nothing here; price_ticket_order already refuses one.
  IF NEW.tier_id IS NOT NULL THEN
    SELECT t.tier_name, t.max_tickets INTO v_tier_name, v_tier_max
    FROM public.showing_price_tiers t
    WHERE t.id = NEW.tier_id
      AND t.showing_id = NEW.showing_id;

    IF v_tier_max IS NOT NULL THEN
      SELECT count(*) INTO v_tier_held
      FROM public.tickets t
      WHERE t.showing_id = NEW.showing_id
        AND t.tier_id = NEW.tier_id
        AND t.seat_id IS NULL
        AND (
          t.status = 'confirmed'
          OR (t.status = 'pending'
              AND t.purchased_at > now() - public.ticket_hold_window())
        );

      IF v_tier_held + 1 > v_tier_max THEN
        -- Read out verbatim to the buyer by ticket-checkout and to staff by
        -- the POS, so it is written for them.
        RAISE EXCEPTION
          '% is sold out for this showing.', v_tier_name
          USING ERRCODE = 'PT409',
                HINT = 'Raise this tier''s ticket limit on the showing if more are genuinely available.';
      END IF;
    END IF;
  END IF;

  -- No showing row, or no capacity recorded: not this trigger's business to
  -- adjudicate. enforce_ticket_pricing already raises on an invalid showing_id.
  IF v_total_seats IS NULL THEN
    RETURN NEW;
  END IF;

  -- Count everyone who is coming, assigned seats included: capacity is a fact
  -- about the room, so an assigned sale consumes space just as a GA sale does.
  -- (Enforcement is still GA-only per the guard above; this governs only what a
  -- GA insert is measured against.) purchased_at is NOT NULL DEFAULT now(), so
  -- the comparison is never NULL.
  SELECT count(*) INTO v_held
  FROM public.tickets t
  WHERE t.showing_id = NEW.showing_id
    AND (
      t.status = 'confirmed'
      OR (t.status = 'pending'
          AND t.purchased_at > now() - public.ticket_hold_window())
    );

  -- v_held excludes NEW: this is BEFORE INSERT, so the row is not in the table
  -- yet. In a multi-row INSERT the trigger fires once per row and earlier rows
  -- of the same statement *are* visible, so a 3-ticket order into a house with
  -- 2 seats left is rejected on its third row and the whole statement rolls
  -- back — the correct outcome for an order that cannot be filled. The tier
  -- count above behaves the same way.
  IF v_held + 1 > v_total_seats THEN
    -- PostgREST maps SQLSTATE 'PT<nnn>' to HTTP <nnn>, so the client-side staff
    -- inserts in StaffPOS and HostDashboard surface this as a 409 carrying this
    -- message, with no error-handling code needed on those paths.
    RAISE EXCEPTION
      'Sold out: all % seats for this showing are already sold or on hold.',
      v_total_seats
      USING ERRCODE = 'PT409',
            HINT = 'Increase this showing''s capacity if more seats are genuinely available.';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_showing_not_past()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_showing public.showings%ROWTYPE;
  v_closes  timestamptz;
BEGIN
  -- A sale Square already made (square-link-sync, BRIEF-square-sales-import):
  -- the money is taken and the person is coming, so a limit, a full house or
  -- a past showing cannot un-sell it. Refusing the row would only hide a paid
  -- buyer from the door and the count from every limit after it. Only the
  -- service role can insert tickets at all (no INSERT policy), and
  -- enforce_ticket_pricing requires these rows to name their Square payment
  -- and line.
  IF NEW.square_import_ref IS NOT NULL
     AND NEW.payment_method IN ('square_link', 'square_online', 'square_pos') THEN
    RETURN NEW;
  END IF;
  SELECT * INTO v_showing
  FROM public.showings
  WHERE id = NEW.showing_id;

  -- No showing row: not this trigger's business to adjudicate.
  -- enforce_ticket_pricing already raises on an invalid showing_id.
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- Asked first, and asked without reference to the clock: a showing that
  -- issues no tickets issues none before it starts, during it, or a year
  -- after. PT409 Conflict rather than the 410 below — the showing is not gone,
  -- it is a showing this row cannot describe.
  IF v_showing.no_ticket_required THEN
    RAISE EXCEPTION 'This showing does not require a ticket.'
      USING ERRCODE = 'PT409',
            HINT = 'Admission is free and open — no ticket is issued, reserved or scanned for this showing.';
  END IF;

  -- Unchanged from 20260819143722. A showing with no start_time fails pricing
  -- for its own reasons and should not be refused here with a sentence that
  -- misdescribes it.
  IF v_showing.start_time IS NULL THEN
    RETURN NEW;
  END IF;

  v_closes := GREATEST(
    public.showing_ends_at(v_showing),
    v_showing.start_time + public.door_grace_window()
  );

  IF now() > v_closes THEN
    RAISE EXCEPTION 'This showing has passed.'
      USING ERRCODE = 'PT410',
            HINT = 'Tickets cannot be sold or issued for a showing that has already taken place.';
  END IF;

  RETURN NEW;
END;
$function$;

COMMENT ON COLUMN public.tickets.square_import_ref IS
  'Set only on tickets sold in Square (payment_method square_link, square_online or square_pos): sq:<Square order id>:<line uid>:<n>. Written by square-link-sync.';

-- 3 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.square_ticket_returns (
  return_order_id text NOT NULL,
  return_line_uid text NOT NULL,
  source_order_id text NOT NULL,
  source_line_uid text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  square_refund_id text,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (return_order_id, return_line_uid)
);
CREATE INDEX IF NOT EXISTS square_ticket_returns_source_idx
  ON public.square_ticket_returns (source_order_id, source_line_uid);
COMMENT ON TABLE public.square_ticket_returns IS
  'Ticket lines Square took back in a return order, as square-link-sync read them. Keyed by the return line; points at the sold line by Square order id + line uid (tickets.square_import_ref sq:<order>:<uid>:<n>).';

ALTER TABLE public.square_ticket_returns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.square_ticket_returns FROM anon, authenticated;
GRANT SELECT ON public.square_ticket_returns TO authenticated;
GRANT ALL ON public.square_ticket_returns TO service_role;
DROP POLICY IF EXISTS "Staff read Square ticket returns" ON public.square_ticket_returns;
CREATE POLICY "Staff read Square ticket returns"
  ON public.square_ticket_returns FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'staff'::app_role));

-- Finding the rows of one sold line by ref prefix.
CREATE INDEX IF NOT EXISTS tickets_square_import_ref_pattern_idx
  ON public.tickets (square_import_ref text_pattern_ops)
  WHERE square_import_ref IS NOT NULL;

-- 4 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.square_sales_sync_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  since timestamptz NOT NULL DEFAULT '2026-08-01T00:00:00Z',
  last_run_at timestamptz,
  last_run jsonb
);
INSERT INTO public.square_sales_sync_state (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
COMMENT ON TABLE public.square_sales_sync_state IS
  'square-link-sync: every Square order updated before `since` has been read. last_run is the latest run''s counts.';

ALTER TABLE public.square_sales_sync_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.square_sales_sync_state FROM anon, authenticated;
GRANT SELECT ON public.square_sales_sync_state TO authenticated;
GRANT ALL ON public.square_sales_sync_state TO service_role;
DROP POLICY IF EXISTS "Staff read the Square sales sync" ON public.square_sales_sync_state;
CREATE POLICY "Staff read the Square sales sync"
  ON public.square_sales_sync_state FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'staff'::app_role));

-- Never backwards: two runs can overlap, and the slower must not undo the faster.
CREATE OR REPLACE FUNCTION public.advance_square_sales_sync(p_since timestamptz)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE public.square_sales_sync_state SET since = GREATEST(since, p_since) WHERE id;
$$;

CREATE OR REPLACE FUNCTION public.record_square_sales_sync_run(p_summary jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE public.square_sales_sync_state SET last_run_at = now(), last_run = p_summary WHERE id;
$$;

REVOKE ALL ON FUNCTION public.advance_square_sales_sync(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_square_sales_sync_run(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_square_sales_sync(timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_square_sales_sync_run(jsonb) TO service_role;

-- 5 ---------------------------------------------------------------------------
-- The function's URL is the catalog guard's with the name swapped: both live on
-- the same project, and the guard's URL is already configured per environment
-- (20260818231500). The key is the guard's Vault secret, the service role key,
-- which square-link-sync accepts as the schedule.
CREATE OR REPLACE FUNCTION public.run_square_sales_sync()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, extensions
AS $$
DECLARE
  v_url text;
  v_key text;
BEGIN
  SELECT replace(value ->> 'url', '/square-catalog-guard', '/square-link-sync') INTO v_url
    FROM app_config WHERE key = 'square_catalog_guard_url';
  SELECT decrypted_secret INTO v_key
    FROM vault.decrypted_secrets WHERE name = 'square_catalog_guard_key';

  -- Not configured is a normal state (a fresh project), not a failure.
  IF v_url IS NULL OR v_key IS NULL OR v_url NOT LIKE '%/square-link-sync' THEN
    RETURN 'unconfigured';
  END IF;

  PERFORM net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body    := '{}'::jsonb,
    timeout_milliseconds := 140000
  );
  RETURN 'dispatched';
END;
$$;

REVOKE ALL ON FUNCTION public.run_square_sales_sync() FROM PUBLIC, anon, authenticated;

-- Existence check, not EXCEPTION WHEN OTHERS: see 20260818231500 for why.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'square-sales-sync') THEN
    PERFORM cron.unschedule('square-sales-sync');
  END IF;
END;
$$;

-- Every 5 minutes, off the hour's first minute.
SELECT cron.schedule('square-sales-sync', '2-59/5 * * * *', $$SELECT public.run_square_sales_sync()$$);

-- 6 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.host_ticket_types(p_showing_ids uuid[])
 RETURNS TABLE(showing_id uuid, ticket_type text, discount_label text, sold bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT t.showing_id,
         COALESCE(
           pt.tier_name,
           CASE t.payment_method
             WHEN 'square_link'   THEN 'Payment link'
             WHEN 'square_online' THEN 'Square Online'
             WHEN 'square_pos'    THEN 'Square register'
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
$function$;
