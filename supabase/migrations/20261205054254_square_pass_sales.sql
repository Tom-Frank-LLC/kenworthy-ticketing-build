-- Pass sales from the Square copy (BRIEF-square-sales-mirror, piece 2).
--
-- Film passes are sold on the Square register, on Square Online, by payment
-- link and on this website, and every one of those sales is an order in
-- Square, so the copy (square_sale_lines) already holds all of them back to
-- 2022, the website's included. Reading pass sales from the copy, and only
-- from it, counts each sale once.
--
-- Not written into film_pass_orders / user_film_passes on purpose. Those rows
-- are this platform's own passes: an account, a QR, a balance, a pickup or
-- mailing to fulfil. A register sale is a card handed over the counter; making
-- it a platform pass would invent a balance nobody can spend and a pickup
-- nobody owes. Production had no activated pass and no recorded admission when
-- this was written (5 Dec 2026), so the platform's pass screens counted only
-- the website's ~30 orders against ~240 sales in Square since August.
--
-- 1. square_sale_channel(source_name): where a Square order was sold, in the
--    words the ticket import uses (square_link.ts methodForSource), plus
--    website and invoice. Square's register sends no source at all on most
--    orders and 'Point of Sale' on the rest; 'Checkout Link' was its name for
--    payment links until Nov 2025, 'Square Online Store' Square Online's in 2022.
-- 2. square_pass_catalog: which Square catalog objects are passes. A category
--    counts every item in it, now and later; an item counts on its own. Seeded
--    with the "9 Film Passes" category and the six pass items Square holds
--    outside it (found by reading every pass-like item in the copy, FINDINGS
--    §4). Week-long "General Admission" items (Star Wars Week, The Lord of the
--    Rings Week) are tickets to a run of shows, not passes, and are left out.
-- 3. square_pass_sale_lines: the copy's sale and refund lines on those items.
-- 4. square_pass_sales(from, to): per pass item, sold and refunded counts by
--    channel and net sales, for the Film Passes tab. Grouped in SQL because
--    PostgREST has no GROUP BY and caps a select at 1000 rows.

-- 1 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.square_sale_channel(p_source text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT CASE btrim(coalesce(p_source, ''))
    WHEN 'Kenworthy Website'   THEN 'website'
    WHEN 'Square Online'       THEN 'square_online'
    WHEN 'Square Online Store' THEN 'square_online'
    WHEN 'Payment Links'       THEN 'payment_link'
    WHEN 'Checkout Link'       THEN 'payment_link'
    WHEN 'Invoices'            THEN 'invoice'
    ELSE 'register'
  END
$$;
COMMENT ON FUNCTION public.square_sale_channel(text) IS
  'Where a Square order was sold, from square_orders.source_name: register (no source, Point of Sale, anything unknown), square_online, payment_link, website (this platform), invoice.';
REVOKE ALL ON FUNCTION public.square_sale_channel(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.square_sale_channel(text) TO authenticated, service_role;

-- 2 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.square_pass_catalog (
  square_id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('category', 'item')),
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.square_pass_catalog IS
  'Square catalog objects whose sales are film passes. kind category = every item in that category; kind item = that item. Read by square_pass_sale_lines.';

ALTER TABLE public.square_pass_catalog ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.square_pass_catalog FROM anon, authenticated;
GRANT SELECT ON public.square_pass_catalog TO authenticated;
GRANT ALL ON public.square_pass_catalog TO service_role;
DROP POLICY IF EXISTS "Admins read the Square copy" ON public.square_pass_catalog;
CREATE POLICY "Admins read the Square copy" ON public.square_pass_catalog FOR SELECT TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

INSERT INTO public.square_pass_catalog (square_id, kind, note) VALUES
  ('YYYDADWWCPCV56NBPUX3XDOD', 'category', '9 Film Passes: Kenworthy Film Pass, MET member pass, festival passes, Movie Night gift card'),
  ('YSDIEZCW4US2TOLAG3N32RCS', 'item', 'Kenworthy Film Pass, Apr 2022 – Mar 2023, filed under 6 Film Tickets'),
  ('XV56HYCGNRE5MBCXDBBN5GGF', 'item', 'Palouse French Film Festival Pass 2022, no category'),
  ('QCX7ZO4PYSZQSKGLEBIP6AVW', 'item', 'Palouse French Film Festival Pass 2023, no category'),
  ('LO7754IBSWPR5QHCBQ6CAVJJ', 'item', 'Palouse French Film Festival Pass 2024, filed under 6 Rental Tickets'),
  ('UQGI2JQATXZDTZ2O5XHNU5Y3', 'item', 'Palouse French Film Festival Pass 2025, filed under 6 Rental Tickets'),
  ('N6TMHY7SVHOIYTTHRZ73VMLQ', 'item', 'The Hunger Games Pass, Dec 2025, no category')
ON CONFLICT (square_id) DO NOTHING;

-- 3 ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.square_pass_sale_lines
WITH (security_invoker = true) AS
SELECT
  s.order_id,
  s.uid,
  s.kind,
  s.paid_at,
  s.sale_date,
  public.square_sale_channel(s.source_name) AS channel,
  s.item_id,
  s.item_name,
  s.variation_name,
  s.quantity,
  s.gross_sales_cents,
  s.discount_cents,
  s.gross_sales_cents - s.discount_cents AS net_sales_cents,
  s.tax_cents,
  s.total_cents
FROM public.square_sale_lines s
JOIN public.square_catalog i ON i.id = s.item_id
WHERE EXISTS (
  SELECT 1 FROM public.square_pass_catalog p
   WHERE (p.kind = 'item' AND p.square_id = s.item_id)
      OR (p.kind = 'category' AND p.square_id = i.category_id)
);

REVOKE ALL ON public.square_pass_sale_lines FROM anon, authenticated;
GRANT SELECT ON public.square_pass_sale_lines TO authenticated;
GRANT SELECT ON public.square_pass_sale_lines TO service_role;
COMMENT ON VIEW public.square_pass_sale_lines IS
  'Square sale and refund lines on film-pass items (square_pass_catalog), with the channel they were sold through. Amounts in cents, positive for refunds too (kind return).';

-- 4 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.square_pass_sales(p_from date DEFAULT NULL, p_to date DEFAULT NULL)
RETURNS TABLE (
  item_id text,
  item_name text,
  first_sale date,
  last_sale date,
  sold numeric,
  refunded numeric,
  register numeric,
  square_online numeric,
  website numeric,
  payment_link numeric,
  invoice numeric,
  net_sales_cents bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
BEGIN
  -- The copy's RLS would answer a non-admin with nothing, which reads as
  -- "no passes sold". Say so instead.
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Pass sales are for admins' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    l.item_id,
    max(l.item_name),
    min(l.sale_date) FILTER (WHERE l.kind = 'sale'),
    max(l.sale_date) FILTER (WHERE l.kind = 'sale'),
    coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'sale'), 0),
    coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'return'), 0),
    coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'sale' AND l.channel = 'register'), 0),
    coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'sale' AND l.channel = 'square_online'), 0),
    coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'sale' AND l.channel = 'website'), 0),
    coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'sale' AND l.channel = 'payment_link'), 0),
    coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'sale' AND l.channel = 'invoice'), 0),
    (coalesce(sum(l.net_sales_cents) FILTER (WHERE l.kind = 'sale'), 0)
      - coalesce(sum(l.net_sales_cents) FILTER (WHERE l.kind = 'return'), 0))::bigint
  FROM public.square_pass_sale_lines l
  WHERE (p_from IS NULL OR l.sale_date >= p_from)
    AND (p_to IS NULL OR l.sale_date <= p_to)
  GROUP BY l.item_id
  ORDER BY 4 DESC NULLS LAST, 2;
END
$$;
COMMENT ON FUNCTION public.square_pass_sales(date, date) IS
  'Film-pass sales from the Square copy between two venue-local dates (inclusive; null = open): per Square pass item, passes sold by channel, refunded, and net sales (before tax, after discounts, less refunds) in cents. Admins only.';
REVOKE ALL ON FUNCTION public.square_pass_sales(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.square_pass_sales(date, date) TO authenticated, service_role;
