-- enforce_ticket_pricing for payment-link tickets (BRIEF-rental-will-call,
-- migration 20261130213405). Runs after every other pricing test, so the
-- branch is checked against the same trigger those tests exercised.
--
-- What must hold:
--   1. A 'square_link' row keeps Square's price and tax; it is not repriced
--      from showings.ticket_price.
--   2. It cannot exist without a Square payment id AND an import ref. Those
--      are what keep the trusted-price branch to square-link-sync alone.
--   3. One import ref, one row.
--   4. Every other payment method is still repriced exactly as before.

-- The stub tickets table predates the payment id column production has.
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS square_payment_id text;

DO $$
DECLARE
  sh uuid;
  t record;
  failed boolean;
BEGIN
  INSERT INTO public.showings (ticket_price) VALUES (8.00) RETURNING id INTO sh;

  -- 1. Square's $10.00 + $0.60 stands, though our listing says $8.
  INSERT INTO public.tickets (showing_id, payment_method, price, tax_amount, total_price, status,
                              square_payment_id, square_import_ref)
  VALUES (sh, 'square_link', 10.00, 0.60, 0, 'pending', 'PAY_1', 'sq:O1:L1:1')
  RETURNING * INTO t;
  ASSERT t.price = 10.00, format('square_link price repriced to %s', t.price);
  ASSERT t.list_price = 10.00, format('list_price %s', t.list_price);
  ASSERT t.tax_amount = 0.60, format('tax %s', t.tax_amount);
  ASSERT t.total_price = 10.60, format('total %s', t.total_price);
  ASSERT t.status = 'confirmed', format('status %s (an imported sale is already paid)', t.status);
  ASSERT t.discount_amount = 0 AND t.discount_id IS NULL, 'no discount on an import';

  -- Negative money is clamped, never stored.
  INSERT INTO public.tickets (showing_id, payment_method, price, tax_amount, total_price,
                              square_payment_id, square_import_ref)
  VALUES (sh, 'square_link', -5, -1, 0, 'PAY_1', 'sq:O1:L1:2')
  RETURNING * INTO t;
  ASSERT t.price = 0 AND t.tax_amount = 0 AND t.total_price = 0, 'negative import clamped to zero';

  -- 2. Without the payment, or without the ref: refused.
  failed := false;
  BEGIN
    INSERT INTO public.tickets (showing_id, payment_method, price, tax_amount, total_price, square_import_ref)
    VALUES (sh, 'square_link', 10, 0.6, 0, 'sq:O2:L1:1');
  EXCEPTION WHEN SQLSTATE 'PT422' THEN failed := true;
  END;
  ASSERT failed, 'square_link without square_payment_id was accepted';

  failed := false;
  BEGIN
    INSERT INTO public.tickets (showing_id, payment_method, price, tax_amount, total_price, square_payment_id)
    VALUES (sh, 'square_link', 10, 0.6, 0, 'PAY_2');
  EXCEPTION WHEN SQLSTATE 'PT422' THEN failed := true;
  END;
  ASSERT failed, 'square_link without square_import_ref was accepted';

  -- 3. The same ref twice.
  failed := false;
  BEGIN
    INSERT INTO public.tickets (showing_id, payment_method, price, tax_amount, total_price,
                                square_payment_id, square_import_ref)
    VALUES (sh, 'square_link', 10, 0.6, 0, 'PAY_1', 'sq:O1:L1:1');
  EXCEPTION WHEN unique_violation THEN failed := true;
  END;
  ASSERT failed, 'a duplicate import ref was accepted';

  -- 4. Any other method claiming a price is still repriced from the listing,
  --    even when it carries an import ref.
  INSERT INTO public.tickets (showing_id, payment_method, price, tax_amount, total_price,
                              square_payment_id, square_import_ref)
  VALUES (sh, 'online', 1.00, 0, 0, 'PAY_3', 'sq:O3:L1:1')
  RETURNING * INTO t;
  ASSERT t.price = 8.00, format('online ticket kept a claimed price %s', t.price);

  RAISE NOTICE 'square_link pricing: all checks passed';
END $$;
