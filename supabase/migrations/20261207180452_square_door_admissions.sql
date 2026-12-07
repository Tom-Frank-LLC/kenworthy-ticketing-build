-- Door admissions from the Square copy (BRIEF-square-sales-mirror, piece 3).
--
-- At the door, a pass holder (Kenworthy Film Pass, Free Film, MET, Silent,
-- festival passes…) is rung up on the Square register as a $0 "… Redeemed"
-- line. None of those reach the platform: production had one film_pass
-- admission since August against ~1,470 redemption lines (FINDINGS §1, §3).
-- This places each line on the showing it was for, so attendance counts them.
--
-- Derived, not copied: placement is computed from the copy every time it is
-- read, so a new line, a refund, a corrected showtime or a staff decision is
-- reflected at once and there is no second copy to drift. Only what a person
-- decided is stored (square_admission_assignments).
--
-- Placement of one line, first rule that applies:
--   staff     — an admin assigned it (or set it aside as not a showing).
--   exact     — the same Square order also sold a ticket we imported
--               (tickets.square_import_ref sq:<order>:…): that showing.
--   window    — a showing started between 1 h after and 2 h before the line
--               was rung (i.e. the line falls 2 h before .. 1 h after a start;
--               93% of lines since Aug 2026, FINDINGS §3). Real showings first;
--               archive rows (is_archival, the imported history, which
--               duplicate real showings 2022–25) only when no real one fits.
--               With two candidates (back-to-back showings), the next one
--               starting no earlier than 30 min before the line: people redeem
--               on the way in, and up to 30 min late.
--   none      — the "needs a show" list.
-- A line's admitted count is its quantity less anything Square took back on a
-- return order pointing at it.
--
-- Attendance only, NOT capacity: these are not ticket rows, so
-- enforce_showing_capacity and every sold/limit count are unchanged. Counting
-- them toward capacity would cut what patrons can buy online in the last hours
-- before a show (redemptions are rung at the door). Left for Tom to decide.
--
-- 1. square_admission_catalog: which Square catalog objects are door
--    admissions. Seeded with the "6 Redeem" category and the one redemption
--    item outside it (French Film Pass Redeemed, 2023, no category).
-- 2. square_admission_assignments: staff decisions on single lines.
-- 3. square_door_admission_lines(from, to): every line rung in the range,
--    placed. Internal (service role and the functions below).
-- 4. square_door_admissions(showing ids): admitted per showing and item, for
--    staff (counts only, no money), e.g. the ticket-holder list.
-- 5. square_door_admission_review(from, to): the placed lines for a range of
--    venue-local dates, for the admin review and "needs a show" list.

-- 1 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.square_admission_catalog (
  square_id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('category', 'item')),
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.square_admission_catalog IS
  'Square catalog objects whose $0 lines are door admissions (a pass redeemed at the door). kind category = every item in it; kind item = that item.';

ALTER TABLE public.square_admission_catalog ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.square_admission_catalog FROM anon, authenticated;
GRANT SELECT ON public.square_admission_catalog TO authenticated;
GRANT ALL ON public.square_admission_catalog TO service_role;
DROP POLICY IF EXISTS "Admins read the Square copy" ON public.square_admission_catalog;
CREATE POLICY "Admins read the Square copy" ON public.square_admission_catalog FOR SELECT TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

INSERT INTO public.square_admission_catalog (square_id, kind, note) VALUES
  ('EQ4O7TBVLAHA2BGDVW22M55P', 'category', '6 Redeem: Kenworthy Film Pass, Free Film, MET, Silent, PFFF, FFF, Hunger Games, Lord of the Rings, Movie Night Gift Pass… Redeemed'),
  ('GRZ5EQYQ3SVO6SIXIUY4LDAQ', 'item', 'French Film Pass Redeemed, Oct 2023, no category')
ON CONFLICT (square_id) DO NOTHING;

-- 2 ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.square_admission_assignments (
  order_id text NOT NULL,
  line_uid text NOT NULL,
  -- null = staff set the line aside: it was not admission to any showing.
  showing_id uuid REFERENCES public.showings (id) ON DELETE CASCADE,
  note text CHECK (note IS NULL OR length(note) <= 500),
  assigned_by uuid DEFAULT auth.uid(),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id, line_uid)
);
COMMENT ON TABLE public.square_admission_assignments IS
  'Staff placement of one Square door-admission line (square_order_lines order_id + uid): showing_id, or null = not a showing. Overrides the automatic placement in square_door_admission_lines.';

ALTER TABLE public.square_admission_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.square_admission_assignments FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.square_admission_assignments TO authenticated;
GRANT ALL ON public.square_admission_assignments TO service_role;
DROP POLICY IF EXISTS "Admins manage door admission assignments" ON public.square_admission_assignments;
CREATE POLICY "Admins manage door admission assignments" ON public.square_admission_assignments
  FOR ALL TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::app_role)))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'admin'::app_role)));

-- 3 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.square_door_admission_lines(p_from timestamptz, p_to timestamptz)
RETURNS TABLE (
  order_id text,
  line_uid text,
  rung_at timestamptz,
  item_id text,
  item_name text,
  variation_name text,
  admitted numeric,
  showing_id uuid,
  how text,
  candidates integer,
  note text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH items AS (
    SELECT i.id
    FROM public.square_catalog i
    WHERE i.type = 'ITEM'
      AND EXISTS (
        SELECT 1 FROM public.square_admission_catalog c
         WHERE (c.kind = 'item' AND c.square_id = i.id)
            OR (c.kind = 'category' AND c.square_id = i.category_id)
      )
  ), sold AS (
    SELECT s.order_id, s.uid, s.paid_at, s.item_id, s.item_name, s.variation_name, s.quantity
    FROM public.square_sale_lines s
    WHERE s.kind = 'sale'
      AND s.item_id IN (SELECT id FROM items)
      AND s.paid_at >= p_from AND s.paid_at < p_to
  ), ret AS (
    SELECT r.source_order_id, r.source_line_uid, sum(r.quantity) AS q
    FROM public.square_sale_lines r
    WHERE r.kind = 'return'
      AND r.item_id IN (SELECT id FROM items)
      AND r.source_order_id IN (SELECT order_id FROM sold)
    GROUP BY 1, 2
  )
  SELECT
    l.order_id,
    l.uid,
    l.paid_at,
    l.item_id,
    l.item_name,
    l.variation_name,
    l.quantity - coalesce(r.q, 0),
    CASE WHEN a.order_id IS NOT NULL THEN a.showing_id ELSE coalesce(ex.showing_id, w.showing_id) END,
    CASE
      WHEN a.order_id IS NOT NULL AND a.showing_id IS NULL THEN 'dismissed'
      WHEN a.order_id IS NOT NULL THEN 'staff'
      WHEN ex.showing_id IS NOT NULL THEN 'exact'
      WHEN w.showing_id IS NOT NULL THEN 'window'
    END,
    coalesce(w.n, 0)::integer,
    a.note
  FROM sold l
  LEFT JOIN ret r ON r.source_order_id = l.order_id AND r.source_line_uid = l.uid
  LEFT JOIN public.square_admission_assignments a ON a.order_id = l.order_id AND a.line_uid = l.uid
  LEFT JOIN LATERAL (
    SELECT t.showing_id
    FROM public.tickets t
    JOIN public.showings sh ON sh.id = t.showing_id
    WHERE t.square_import_ref LIKE 'sq:' || l.order_id || ':%'
    ORDER BY abs(extract(epoch FROM sh.start_time - l.paid_at))
    LIMIT 1
  ) ex ON true
  LEFT JOIN LATERAL (
    SELECT c.id AS showing_id, c.n
    FROM (
      SELECT sh.id, sh.start_time, coalesce(sh.is_archival, false) AS archival,
             count(*) OVER (PARTITION BY coalesce(sh.is_archival, false)) AS n
      FROM public.showings sh
      WHERE sh.cancelled_at IS NULL
        AND sh.start_time BETWEEN l.paid_at - interval '1 hour' AND l.paid_at + interval '2 hours'
    ) c
    ORDER BY c.archival,
             (c.start_time >= l.paid_at - interval '30 minutes') DESC,
             CASE WHEN c.start_time >= l.paid_at - interval '30 minutes' THEN c.start_time END ASC,
             c.start_time DESC
    LIMIT 1
  ) w ON true
$$;
COMMENT ON FUNCTION public.square_door_admission_lines(timestamptz, timestamptz) IS
  'Square door-admission lines rung in [from, to), each placed on a showing: how = staff | dismissed | exact | window | null (needs a show). candidates = showings in the window of the kind chosen. Internal: called by square_door_admissions and square_door_admission_review.';
REVOKE ALL ON FUNCTION public.square_door_admission_lines(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.square_door_admission_lines(timestamptz, timestamptz) TO service_role;

-- 4 ---------------------------------------------------------------------------
-- Staff, not only admins: the ticket-holder list is opened from the box office
-- too, and a count of people admitted carries no money. Lines are read 12 h
-- either side of the showings, which covers every automatic placement (the
-- window is 2 h) and any staff assignment, since the review only offers
-- showings on the line's own day.
CREATE OR REPLACE FUNCTION public.square_door_admissions(p_showing_ids uuid[])
RETURNS TABLE (showing_id uuid, item_name text, admitted numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_from timestamptz;
  v_to timestamptz;
BEGIN
  IF NOT public.has_role(auth.uid(), 'staff'::app_role) THEN
    RAISE EXCEPTION 'Door admissions are for staff' USING ERRCODE = '42501';
  END IF;

  SELECT min(s.start_time) - interval '12 hours', max(s.start_time) + interval '12 hours'
    INTO v_from, v_to
    FROM public.showings s WHERE s.id = ANY (p_showing_ids);
  IF v_from IS NULL THEN RETURN; END IF;

  RETURN QUERY
  SELECT l.showing_id, l.item_name, sum(l.admitted)
  FROM public.square_door_admission_lines(v_from, v_to) l
  WHERE l.showing_id = ANY (p_showing_ids)
    AND l.admitted > 0
  GROUP BY 1, 2
  ORDER BY 1, 3 DESC;
END
$$;
COMMENT ON FUNCTION public.square_door_admissions(uuid[]) IS
  'People admitted at the door on a pass, rung on the Square register, per showing and redemption item. Attendance only: not tickets, not counted toward capacity. Staff.';
REVOKE ALL ON FUNCTION public.square_door_admissions(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.square_door_admissions(uuid[]) TO authenticated, service_role;

-- 5 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.square_door_admission_review(p_from date, p_to date)
RETURNS TABLE (
  order_id text,
  line_uid text,
  rung_at timestamptz,
  item_name text,
  variation_name text,
  admitted numeric,
  showing_id uuid,
  showing_start timestamptz,
  showing_title text,
  how text,
  candidates integer,
  note text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Door admission review is for admins' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT l.order_id, l.line_uid, l.rung_at, l.item_name, l.variation_name, l.admitted,
         l.showing_id, sh.start_time,
         coalesce(m.title, e.title, lp.title),
         l.how, l.candidates, l.note
  FROM public.square_door_admission_lines(
         (p_from::timestamp AT TIME ZONE 'America/Los_Angeles'),
         ((p_to + 1)::timestamp AT TIME ZONE 'America/Los_Angeles')) l
  LEFT JOIN public.showings sh ON sh.id = l.showing_id
  LEFT JOIN public.movies m ON m.id = sh.movie_id
  LEFT JOIN public.events e ON e.id = sh.event_id
  LEFT JOIN public.live_performances lp ON lp.id = sh.live_performance_id
  WHERE l.admitted > 0
  ORDER BY l.rung_at;
END
$$;
COMMENT ON FUNCTION public.square_door_admission_review(date, date) IS
  'Square door-admission lines rung between two venue-local dates (inclusive), with the showing each was placed on and how (staff | dismissed | exact | window | null = needs a show). Admins.';
REVOKE ALL ON FUNCTION public.square_door_admission_review(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.square_door_admission_review(date, date) TO authenticated, service_role;
