-- Concessions and other sales from the Square copy. BRIEF-square-sales-mirror, piece 4.
--
-- The concession stand rings up on Square's own register, so `concession_sales`
-- has been empty since August and every screen that read it (Box Office → Today,
-- Labor vs sales) showed the stand as $0. The copy (`square_sale_lines`) holds
-- every Square sale since March 2022; this reads it.
--
-- 1. square_report_category(category, item) and square_report_bucket(category):
--    the one SQL copy of the Overview's rules in _shared/square-reporting.ts
--    (typedInCategory and bucketFor). The vectors in
--    supabase/tests/report_bucket/check.sql are checked against both: the Deno
--    test reads that file and runs the TS rules on it; the SQL file runs these
--    functions on it against a linked database. Change one side, change both.
-- 2. square_report_lines: square_sale_lines with the report category, bucket,
--    and net per line (gross − discounts; a return line's own net is what was
--    given back).
-- 3. Three admin-only aggregates (PostgREST caps raw rows at 1000, so nothing
--    sends lines to the browser): by category, by item within one category,
--    and by day.
--
-- Categories are each item's category TODAY, from the catalog copy. Square's
-- own reports file a sale under the category the item had when it was sold.
-- Monthly totals agree to the cent either way (measured 7 Dec 2026 for Jul 2023,
-- Dec 2024, Oct and Nov 2026); the split differs for months before staff
-- reorganised the categories, e.g. 2023's "6 Film Ticket Sale". Today's
-- categories give one consistent taxonomy across years, which is what a
-- year-on-year concessions report needs.

-- 1 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.square_report_category(p_category text, p_item text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  -- typedInCategory: only items with no category are re-filed by name.
  SELECT CASE
    WHEN p_category IS NOT NULL AND p_category <> '' THEN p_category
    WHEN p_item ~* '^\s*fall\s+fundrais' THEN 'Fall Fundraiser'
    ELSE 'Uncategorized'
  END;
$$;

CREATE OR REPLACE FUNCTION public.square_report_bucket(p_category text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  -- bucketFor, in the same order: named sets, then the numbered taxonomy.
  SELECT CASE
    WHEN p_category IS NULL OR p_category = '' THEN 'other'
    WHEN p_category IN ('6 Film Tickets', '6 METLive Tickets', '6 Live Event Tickets',
                        '6 NT Live Tickets', '6 Rental Tickets') THEN 'tickets'
    WHEN p_category IN ('1 Combos', '2 Candy', '3 Bottles', '3 Soda', '4 Beer', '4 Wine',
                        '4 Cocktails & Wine', '5 Popcorn', 'Cafe', 'Cocktails', 'Concessions') THEN 'concessions'
    WHEN p_category IN ('9 Film Passes') THEN 'passes'
    WHEN p_category IN ('Theater Rental', 'Marquee Rental', 'Film Licensing Fees', 'Poster Print') THEN 'rentals'
    -- "6 Redeem": $0 door admissions on a pass, not sales (bucketFor).
    WHEN p_category ~* '\yredeem' THEN 'other'
    WHEN p_category ~ '^6\s' THEN 'tickets'
    WHEN p_category ~ '^[1-5]\s' THEN 'concessions'
    WHEN p_category ~ '^9\s' OR p_category ~* '\ypass(es)?\y' THEN 'passes'
    WHEN p_category ~* '\yrental\y' THEN 'rentals'
    ELSE 'other'
  END;
$$;

REVOKE ALL ON FUNCTION public.square_report_category(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.square_report_bucket(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.square_report_category(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.square_report_bucket(text) TO authenticated, service_role;

-- 2 ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.square_report_lines
WITH (security_invoker = true) AS
SELECT
  s.order_id,
  s.uid,
  s.kind,
  s.sale_date,
  s.item_name,
  public.square_report_category(s.category_name, s.item_name) AS category,
  public.square_report_bucket(public.square_report_category(s.category_name, s.item_name)) AS bucket,
  s.quantity,
  s.gross_sales_cents,
  s.discount_cents,
  s.gross_sales_cents - s.discount_cents AS net_cents
FROM public.square_sale_lines s;

REVOKE ALL ON public.square_report_lines FROM anon, authenticated;
GRANT SELECT ON public.square_report_lines TO authenticated;
GRANT SELECT ON public.square_report_lines TO service_role;
COMMENT ON VIEW public.square_report_lines IS
  'square_sale_lines with the report category (today''s catalog category; typed-in Fall Fundraiser lines as "Fall Fundraiser"), its bucket (tickets, concessions, passes, rentals, other) and net cents (gross − discounts). kind return amounts are positive.';

-- 3 ---------------------------------------------------------------------------
-- The copy's RLS answers a non-admin with no rows, which would read as "nothing
-- sold". Each aggregate says so instead.

CREATE OR REPLACE FUNCTION public.square_sales_by_category(p_from date, p_to date)
RETURNS TABLE (
  bucket text,
  category text,
  quantity numeric,
  gross_cents bigint,
  discount_cents bigint,
  returned_cents bigint,
  net_cents bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Sales reports are for admins' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT
    max(l.bucket),
    l.category,
    coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'sale'), 0)
      - coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'return'), 0),
    coalesce(sum(l.gross_sales_cents) FILTER (WHERE l.kind = 'sale'), 0)::bigint,
    coalesce(sum(l.discount_cents) FILTER (WHERE l.kind = 'sale'), 0)::bigint,
    coalesce(sum(l.net_cents) FILTER (WHERE l.kind = 'return'), 0)::bigint,
    (coalesce(sum(l.net_cents) FILTER (WHERE l.kind = 'sale'), 0)
      - coalesce(sum(l.net_cents) FILTER (WHERE l.kind = 'return'), 0))::bigint
  FROM public.square_report_lines l
  WHERE l.sale_date BETWEEN p_from AND p_to
  GROUP BY l.category
  ORDER BY 7 DESC, 2;
END
$$;
COMMENT ON FUNCTION public.square_sales_by_category(date, date) IS
  'Square sales between two venue-local dates (inclusive), per report category: quantity (sold − returned), gross, discounts, returned (net of discounts) and net, in cents, before tax. Admins only.';

CREATE OR REPLACE FUNCTION public.square_sales_by_item(p_from date, p_to date, p_category text)
RETURNS TABLE (
  item_name text,
  quantity numeric,
  gross_cents bigint,
  discount_cents bigint,
  returned_cents bigint,
  net_cents bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Sales reports are for admins' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT
    coalesce(l.item_name, '(unnamed)'),
    coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'sale'), 0)
      - coalesce(sum(l.quantity) FILTER (WHERE l.kind = 'return'), 0),
    coalesce(sum(l.gross_sales_cents) FILTER (WHERE l.kind = 'sale'), 0)::bigint,
    coalesce(sum(l.discount_cents) FILTER (WHERE l.kind = 'sale'), 0)::bigint,
    coalesce(sum(l.net_cents) FILTER (WHERE l.kind = 'return'), 0)::bigint,
    (coalesce(sum(l.net_cents) FILTER (WHERE l.kind = 'sale'), 0)
      - coalesce(sum(l.net_cents) FILTER (WHERE l.kind = 'return'), 0))::bigint
  FROM public.square_report_lines l
  WHERE l.sale_date BETWEEN p_from AND p_to
    AND l.category = p_category
  GROUP BY coalesce(l.item_name, '(unnamed)')
  ORDER BY 6 DESC, 1
  -- Under PostgREST's 1000-row cap, so a cut list is ours and said on screen.
  LIMIT 500;
END
$$;
COMMENT ON FUNCTION public.square_sales_by_item(date, date, text) IS
  'Items within one report category between two venue-local dates: quantity, gross, discounts, returned and net cents. At most 500 rows, largest net first. Admins only.';

CREATE OR REPLACE FUNCTION public.square_sales_by_day(p_from date, p_to date)
RETURNS TABLE (
  sale_date date,
  tickets_cents bigint,
  concessions_cents bigint,
  passes_cents bigint,
  rentals_cents bigint,
  other_cents bigint,
  net_cents bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Sales reports are for admins' USING ERRCODE = '42501';
  END IF;
  -- One row per day, so a range over ~2.7 years would pass PostgREST's 1000-row
  -- cap and be cut without an error. Refuse it instead.
  IF p_to - p_from > 900 THEN
    RAISE EXCEPTION 'Choose a range of at most 900 days' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
  SELECT
    l.sale_date,
    coalesce(sum(CASE WHEN l.kind = 'sale' THEN l.net_cents ELSE -l.net_cents END) FILTER (WHERE l.bucket = 'tickets'), 0)::bigint,
    coalesce(sum(CASE WHEN l.kind = 'sale' THEN l.net_cents ELSE -l.net_cents END) FILTER (WHERE l.bucket = 'concessions'), 0)::bigint,
    coalesce(sum(CASE WHEN l.kind = 'sale' THEN l.net_cents ELSE -l.net_cents END) FILTER (WHERE l.bucket = 'passes'), 0)::bigint,
    coalesce(sum(CASE WHEN l.kind = 'sale' THEN l.net_cents ELSE -l.net_cents END) FILTER (WHERE l.bucket = 'rentals'), 0)::bigint,
    coalesce(sum(CASE WHEN l.kind = 'sale' THEN l.net_cents ELSE -l.net_cents END) FILTER (WHERE l.bucket = 'other'), 0)::bigint,
    coalesce(sum(CASE WHEN l.kind = 'sale' THEN l.net_cents ELSE -l.net_cents END), 0)::bigint
  FROM public.square_report_lines l
  WHERE l.sale_date BETWEEN p_from AND p_to
  GROUP BY l.sale_date
  ORDER BY l.sale_date;
END
$$;
COMMENT ON FUNCTION public.square_sales_by_day(date, date) IS
  'Net Square sales (before tax, after discounts, less returns) per venue-local day and bucket, in cents. At most 900 days. Admins only.';

REVOKE ALL ON FUNCTION public.square_sales_by_category(date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.square_sales_by_item(date, date, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.square_sales_by_day(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.square_sales_by_category(date, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.square_sales_by_item(date, date, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.square_sales_by_day(date, date) TO authenticated, service_role;
