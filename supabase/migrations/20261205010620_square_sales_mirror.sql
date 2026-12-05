-- The platform's copy of Square's sales. BRIEF-square-sales-mirror.
--
-- Every order Square holds, back to its first (28 Mar 2022), with its lines,
-- returns and payments, plus the catalog names and categories those lines
-- point at. square-mirror (an edge function, on a 5-minute schedule) fills and
-- refreshes these; nothing else writes them. Square stays the record: these are
-- a copy, read-only to everyone but the service role.
--
-- What it is for: Square's register sells most of the theatre's tickets, all of
-- its passes, concessions, rentals, and rings up every pass admission at the
-- door, and none of that passes through this platform. With a local copy those
-- sales can be joined to our showings, passes and patrons. Later pieces (pass
-- sales, door admissions, reporting) read from here.
--
-- 1. square_catalog: items, variations and categories, deleted ones included
--    (most old show items are deleted, and their sales still need a name).
-- 2. square_orders / square_order_lines / square_order_tenders.
--    paid_at is when Square counts the order as a sale (null = it does not);
--    the rule is in _shared/square_mirror.ts paidAt() and was measured against
--    Square's Reporting API to the cent.
-- 3. square_mirror_apply(): one page of orders in one transaction. An order is
--    only replaced by a newer or equal version, so two overlapping runs cannot
--    put back an older copy; its lines and tenders are replaced with it.
-- 4. square_sale_lines: the view reports read. One row per sold or returned
--    line of a paid order, with venue-local date and the item's category.
-- 5. square_mirror_state + a schedule, as square-sales-sync (20261204224042).
--
-- Admin-only to read, like every other money figure here (square-analytics,
-- square-transactions and qbo-sync all require admin). Card numbers are never
-- copied: a tender keeps its type, status, amount and card brand only.

-- 1 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.square_catalog (
  id text PRIMARY KEY,
  type text NOT NULL,
  item_id text,
  name text,
  variation_name text,
  product_type text,
  category_id text,
  is_deleted boolean NOT NULL DEFAULT false,
  updated_at timestamptz,
  version bigint,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS square_catalog_item_idx ON public.square_catalog (item_id) WHERE item_id IS NOT NULL;
COMMENT ON TABLE public.square_catalog IS
  'Copy of Square catalog ITEM / ITEM_VARIATION / CATEGORY objects, deleted ones kept. Written by square-mirror only.';

-- 2 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.square_orders (
  id text PRIMARY KEY,
  location_id text,
  state text NOT NULL,
  source_name text,
  customer_id text,
  reference_id text,
  team_member_id text,
  recipient_name text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  closed_at timestamptz,
  paid_at timestamptz,
  total_cents bigint NOT NULL DEFAULT 0,
  tax_cents bigint NOT NULL DEFAULT 0,
  discount_cents bigint NOT NULL DEFAULT 0,
  tip_cents bigint NOT NULL DEFAULT 0,
  service_charge_cents bigint NOT NULL DEFAULT 0,
  returned_cents bigint NOT NULL DEFAULT 0,
  version bigint,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS square_orders_paid_at_idx ON public.square_orders (paid_at) WHERE paid_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS square_orders_created_at_idx ON public.square_orders (created_at);
COMMENT ON TABLE public.square_orders IS
  'Copy of every Square order. paid_at = when Square counts it as a sale (first tender not FAILED/VOIDED, order OPEN or COMPLETED); null = not a sale. Written by square-mirror only.';

CREATE TABLE IF NOT EXISTS public.square_order_lines (
  order_id text NOT NULL REFERENCES public.square_orders (id) ON DELETE CASCADE,
  uid text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('sale', 'return')),
  catalog_object_id text,
  item_type text,
  name text,
  variation_name text,
  quantity numeric NOT NULL DEFAULT 0,
  base_price_cents bigint NOT NULL DEFAULT 0,
  gross_sales_cents bigint NOT NULL DEFAULT 0,
  discount_cents bigint NOT NULL DEFAULT 0,
  tax_cents bigint NOT NULL DEFAULT 0,
  total_cents bigint NOT NULL DEFAULT 0,
  note text,
  source_order_id text,
  source_line_uid text,
  PRIMARY KEY (order_id, uid)
);
CREATE INDEX IF NOT EXISTS square_order_lines_catalog_idx ON public.square_order_lines (catalog_object_id) WHERE catalog_object_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS square_order_lines_source_idx ON public.square_order_lines (source_order_id, source_line_uid) WHERE source_order_id IS NOT NULL;
COMMENT ON TABLE public.square_order_lines IS
  'Lines of square_orders. kind sale = line_items; kind return = returns[].return_line_items on a return order, pointing at the sold line by source_order_id + source_line_uid. Amounts are Square''s own fields, in cents.';

CREATE TABLE IF NOT EXISTS public.square_order_tenders (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES public.square_orders (id) ON DELETE CASCADE,
  payment_id text,
  type text NOT NULL,
  status text,
  amount_cents bigint NOT NULL DEFAULT 0,
  tip_cents bigint NOT NULL DEFAULT 0,
  card_brand text,
  created_at timestamptz
);
CREATE INDEX IF NOT EXISTS square_order_tenders_order_idx ON public.square_order_tenders (order_id);
CREATE INDEX IF NOT EXISTS square_order_tenders_payment_idx ON public.square_order_tenders (payment_id) WHERE payment_id IS NOT NULL;
COMMENT ON TABLE public.square_order_tenders IS
  'Payments on square_orders: type, status, amount, card brand. No card numbers.';

-- Read: admins. Write: the service role only (no write policies).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['square_catalog', 'square_orders', 'square_order_lines', 'square_order_tenders'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('DROP POLICY IF EXISTS "Admins read the Square copy" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Admins read the Square copy" ON public.%I FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), ''admin''::app_role)))', t);
  END LOOP;
END;
$$;

-- 3 ---------------------------------------------------------------------------
-- p_orders: [MirrorOrder], p_lines: [MirrorLine], p_tenders: [MirrorTender],
-- exactly as _shared/square_mirror.ts builds them. Returns how many orders were
-- written (an order older than the stored copy is skipped).
CREATE OR REPLACE FUNCTION public.square_mirror_apply(p_orders jsonb, p_lines jsonb, p_tenders jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_written text[];
BEGIN
  WITH incoming AS (
    SELECT * FROM jsonb_to_recordset(p_orders) AS o(
      id text, location_id text, state text, source_name text, customer_id text, reference_id text,
      team_member_id text, recipient_name text, created_at timestamptz, updated_at timestamptz,
      closed_at timestamptz, paid_at timestamptz, total_cents bigint, tax_cents bigint,
      discount_cents bigint, tip_cents bigint, service_charge_cents bigint, returned_cents bigint, version bigint)
  ), up AS (
    INSERT INTO public.square_orders AS s (id, location_id, state, source_name, customer_id, reference_id,
      team_member_id, recipient_name, created_at, updated_at, closed_at, paid_at, total_cents, tax_cents,
      discount_cents, tip_cents, service_charge_cents, returned_cents, version, synced_at)
    SELECT DISTINCT ON (id) id, location_id, state, source_name, customer_id, reference_id, team_member_id,
      recipient_name, created_at, updated_at, closed_at, paid_at, total_cents, tax_cents, discount_cents,
      tip_cents, service_charge_cents, returned_cents, version, now()
    FROM incoming
    ORDER BY id, version DESC NULLS LAST, updated_at DESC
    ON CONFLICT (id) DO UPDATE SET
      location_id = excluded.location_id, state = excluded.state, source_name = excluded.source_name,
      customer_id = excluded.customer_id, reference_id = excluded.reference_id,
      team_member_id = excluded.team_member_id, recipient_name = excluded.recipient_name,
      created_at = excluded.created_at, updated_at = excluded.updated_at, closed_at = excluded.closed_at,
      paid_at = excluded.paid_at, total_cents = excluded.total_cents, tax_cents = excluded.tax_cents,
      discount_cents = excluded.discount_cents, tip_cents = excluded.tip_cents,
      service_charge_cents = excluded.service_charge_cents, returned_cents = excluded.returned_cents,
      version = excluded.version, synced_at = now()
    WHERE coalesce(excluded.version, 0) >= coalesce(s.version, 0)
      AND excluded.updated_at >= s.updated_at
    RETURNING s.id
  )
  SELECT coalesce(array_agg(id), '{}') INTO v_written FROM up;

  DELETE FROM public.square_order_lines WHERE order_id = ANY (v_written);
  DELETE FROM public.square_order_tenders WHERE order_id = ANY (v_written);

  INSERT INTO public.square_order_lines (order_id, uid, kind, catalog_object_id, item_type, name, variation_name,
    quantity, base_price_cents, gross_sales_cents, discount_cents, tax_cents, total_cents, note,
    source_order_id, source_line_uid)
  SELECT order_id, uid, kind, catalog_object_id, item_type, name, variation_name, quantity, base_price_cents,
    gross_sales_cents, discount_cents, tax_cents, total_cents, note, source_order_id, source_line_uid
  FROM jsonb_to_recordset(p_lines) AS l(order_id text, uid text, kind text, catalog_object_id text,
    item_type text, name text, variation_name text, quantity numeric, base_price_cents bigint,
    gross_sales_cents bigint, discount_cents bigint, tax_cents bigint, total_cents bigint, note text,
    source_order_id text, source_line_uid text)
  WHERE order_id = ANY (v_written)
  ON CONFLICT (order_id, uid) DO NOTHING;

  INSERT INTO public.square_order_tenders (id, order_id, payment_id, type, status, amount_cents, tip_cents,
    card_brand, created_at)
  SELECT id, order_id, payment_id, type, status, amount_cents, tip_cents, card_brand, created_at
  FROM jsonb_to_recordset(p_tenders) AS t(id text, order_id text, payment_id text, type text, status text,
    amount_cents bigint, tip_cents bigint, card_brand text, created_at timestamptz)
  WHERE order_id = ANY (v_written)
  ON CONFLICT (id) DO UPDATE SET order_id = excluded.order_id, payment_id = excluded.payment_id,
    type = excluded.type, status = excluded.status, amount_cents = excluded.amount_cents,
    tip_cents = excluded.tip_cents, card_brand = excluded.card_brand, created_at = excluded.created_at;

  RETURN cardinality(v_written);
END;
$$;

CREATE OR REPLACE FUNCTION public.square_mirror_apply_catalog(p_objects jsonb)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH up AS (
    INSERT INTO public.square_catalog AS c (id, type, item_id, name, variation_name, product_type, category_id,
      is_deleted, updated_at, version, synced_at)
    -- A page lists a variation inside its item and, when it changed on its own,
    -- by itself too: keep one copy, the newest.
    SELECT DISTINCT ON (id) id, type, item_id, name, variation_name, product_type, category_id,
      coalesce(is_deleted, false), updated_at, version, now()
    FROM jsonb_to_recordset(p_objects) AS o(id text, type text, item_id text, name text, variation_name text,
      product_type text, category_id text, is_deleted boolean, updated_at timestamptz, version bigint)
    ORDER BY id, version DESC NULLS LAST
    ON CONFLICT (id) DO UPDATE SET type = excluded.type, item_id = excluded.item_id, name = excluded.name,
      variation_name = excluded.variation_name, product_type = excluded.product_type,
      category_id = excluded.category_id, is_deleted = excluded.is_deleted, updated_at = excluded.updated_at,
      version = excluded.version, synced_at = now()
    WHERE coalesce(excluded.version, 0) >= coalesce(c.version, 0)
    RETURNING 1
  )
  SELECT count(*)::integer FROM up;
$$;

REVOKE ALL ON FUNCTION public.square_mirror_apply(jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.square_mirror_apply_catalog(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.square_mirror_apply(jsonb, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.square_mirror_apply_catalog(jsonb) TO service_role;

-- 4 ---------------------------------------------------------------------------
-- One row per line of an order Square counts as a sale. Sales and returns both
-- appear, returns as their own kind with positive amounts (as Square sends
-- them); a report subtracts them. sale_date is the venue's calendar date of
-- paid_at, which is how Square's own reports date a sale.
-- security_invoker: a reader sees only what the tables' policies let them.
CREATE OR REPLACE VIEW public.square_sale_lines
WITH (security_invoker = true) AS
SELECT
  l.order_id,
  l.uid,
  l.kind,
  o.paid_at,
  (o.paid_at AT TIME ZONE 'America/Los_Angeles')::date AS sale_date,
  o.source_name,
  o.state,
  l.catalog_object_id,
  v.item_id,
  coalesce(i.name, l.name) AS item_name,
  l.variation_name,
  cat.name AS category_name,
  i.product_type,
  l.item_type,
  l.quantity,
  l.base_price_cents,
  l.gross_sales_cents,
  l.discount_cents,
  l.tax_cents,
  l.total_cents,
  l.note,
  l.source_order_id,
  l.source_line_uid
FROM public.square_order_lines l
JOIN public.square_orders o ON o.id = l.order_id
LEFT JOIN public.square_catalog v ON v.id = l.catalog_object_id AND v.type = 'ITEM_VARIATION'
LEFT JOIN public.square_catalog i ON i.id = v.item_id
LEFT JOIN public.square_catalog cat ON cat.id = i.category_id
WHERE o.paid_at IS NOT NULL;

REVOKE ALL ON public.square_sale_lines FROM anon, authenticated;
GRANT SELECT ON public.square_sale_lines TO authenticated;
GRANT SELECT ON public.square_sale_lines TO service_role;

COMMENT ON VIEW public.square_sale_lines IS
  'Lines of Square orders that Square counts as sales (square_orders.paid_at set), with venue-local sale_date and catalog item/category. kind return = a refunded line, amounts positive.';

-- 5 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.square_mirror_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  orders_since timestamptz NOT NULL DEFAULT '2022-01-01T00:00:00Z',
  catalog_since timestamptz,
  last_run_at timestamptz,
  last_run jsonb
);
INSERT INTO public.square_mirror_state (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
COMMENT ON TABLE public.square_mirror_state IS
  'square-mirror: every Square order updated before orders_since is copied; catalog objects changed before catalog_since likewise. last_run is the latest run''s counts.';

ALTER TABLE public.square_mirror_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.square_mirror_state FROM anon, authenticated;
GRANT SELECT ON public.square_mirror_state TO authenticated;
GRANT ALL ON public.square_mirror_state TO service_role;
DROP POLICY IF EXISTS "Admins read the Square copy" ON public.square_mirror_state;
CREATE POLICY "Admins read the Square copy" ON public.square_mirror_state FOR SELECT TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

-- Never backwards: two runs can overlap, and the slower must not undo the faster.
CREATE OR REPLACE FUNCTION public.advance_square_mirror(p_orders_since timestamptz, p_catalog_since timestamptz)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE public.square_mirror_state
     SET orders_since = GREATEST(orders_since, coalesce(p_orders_since, orders_since)),
         catalog_since = CASE WHEN p_catalog_since IS NULL THEN catalog_since
                              ELSE GREATEST(coalesce(catalog_since, p_catalog_since), p_catalog_since) END
   WHERE id;
$$;

CREATE OR REPLACE FUNCTION public.record_square_mirror_run(p_summary jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE public.square_mirror_state SET last_run_at = now(), last_run = p_summary WHERE id;
$$;

REVOKE ALL ON FUNCTION public.advance_square_mirror(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_square_mirror_run(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_square_mirror(timestamptz, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_square_mirror_run(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.run_square_mirror()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, extensions
AS $$
DECLARE
  v_url text;
  v_key text;
BEGIN
  SELECT replace(value ->> 'url', '/square-catalog-guard', '/square-mirror') INTO v_url
    FROM app_config WHERE key = 'square_catalog_guard_url';
  SELECT decrypted_secret INTO v_key
    FROM vault.decrypted_secrets WHERE name = 'square_catalog_guard_key';

  IF v_url IS NULL OR v_key IS NULL OR v_url NOT LIKE '%/square-mirror' THEN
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

REVOKE ALL ON FUNCTION public.run_square_mirror() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'square-mirror') THEN
    PERFORM cron.unschedule('square-mirror');
  END IF;
END;
$$;

-- Every 5 minutes, two minutes after square-sales-sync so they do not overlap.
SELECT cron.schedule('square-mirror', '4-59/5 * * * *', $$SELECT public.run_square_mirror()$$);
