-- Payment-link sales become door tickets (BRIEF-rental-will-call).
--
-- Square payment links sell catalog variations without our platform seeing the
-- sale, so those buyers were missing from POS Presales and the ticket-holder
-- list. square-link-sync now imports them as tickets with
-- payment_method = 'square_link'.
--
-- 1. square_import_ref: "sq:<order id>:<line uid>:<n>", one per admitted
--    person. Unique, so a re-run never duplicates a ticket.
-- 2. enforce_ticket_pricing keeps Square's price for those rows instead of
--    repricing them from our listing. Body otherwise unchanged from
--    20260921203017_ticket_discounts.sql (checked identical to staging's live
--    definition on 2026-11-30).

ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS square_import_ref text;

CREATE UNIQUE INDEX IF NOT EXISTS tickets_square_import_ref_key
  ON public.tickets (square_import_ref)
  WHERE square_import_ref IS NOT NULL;

COMMENT ON COLUMN public.tickets.square_import_ref IS
  'Set only on payment_method = ''square_link'' rows: sq:<Square order id>:<line uid>:<n>. Written by square-link-sync.';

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

  -- A ticket sold through a Square payment link (BRIEF-rental-will-call). The
  -- sale happened in Square, at Square's price, before this row existed; the row
  -- only records who is coming. So the price is Square's, not ours: repricing
  -- it from showings.ticket_price would make our records disagree with money
  -- Square actually took. Only square-link-sync writes these, as service role,
  -- and it must name the Square payment and the line it came from — which no
  -- other path (create_ticket_order included) can supply.
  IF NEW.payment_method = 'square_link' THEN
    IF NEW.square_payment_id IS NULL OR NEW.square_import_ref IS NULL THEN
      RAISE EXCEPTION 'A payment-link ticket needs its Square payment and line'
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
