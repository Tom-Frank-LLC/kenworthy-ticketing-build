-- The Centennial Series tickets on /history move out of the bundle and into a
-- table, so admins can add, replace or remove them from Admin › Pages › History
-- the way they already edit milestones.
--
-- Until now the eleven tickets were a constant in
-- src/components/history/CentennialTicket.tsx with Vite-imported images, whose
-- URLs carry a build hash and cannot be stored. The images now live in
-- public/images/history/centennial/ at stable paths (the same move
-- 20261113214659 made for milestone photos). A replacement uploaded from the
-- admin goes to the public `posters` bucket (folder history/tickets/) as a
-- full URL.
--
-- One ticket per printed year: the page places a ticket by its year, beside
-- that year's milestone or on a row of its own, and two in one year would
-- have nowhere sensible to go.
--
-- Access mirrors kenworthy_history: anyone reads, admins write.

CREATE TABLE public.centennial_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  -- The date printed on the ticket. Its year places it on the timeline.
  printed_date date NOT NULL,
  printed_year int GENERATED ALWAYS AS (EXTRACT(YEAR FROM printed_date)::int) STORED,
  front_url text NOT NULL CHECK (btrim(front_url) <> ''),
  back_url text NOT NULL CHECK (btrim(back_url) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT centennial_tickets_one_per_year UNIQUE (printed_year)
);

-- The project's legacy default privileges hand anon and authenticated every
-- right on a new table, TRUNCATE included, which RLS does not cover. Take
-- them back first, then grant only what the page and the editor use.
REVOKE ALL ON public.centennial_tickets FROM anon;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.centennial_tickets FROM authenticated;
GRANT SELECT ON public.centennial_tickets TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.centennial_tickets TO authenticated;
GRANT ALL ON public.centennial_tickets TO service_role;

ALTER TABLE public.centennial_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read centennial tickets"
  ON public.centennial_tickets FOR SELECT
  USING (true);
CREATE POLICY "Admins manage centennial tickets"
  ON public.centennial_tickets FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_centennial_tickets_updated
  BEFORE UPDATE ON public.centennial_tickets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- The eleven tickets the page has shown since #474/#477. Idempotent on the
-- year, so re-running this never duplicates or overwrites one.
INSERT INTO public.centennial_tickets (title, printed_date, front_url, back_url)
SELECT v.title, v.printed_date::date,
       '/images/history/centennial/' || v.slug || '-front.webp',
       '/images/history/centennial/' || v.slug || '-back.webp'
FROM (VALUES
  ('The General',             '1926-02-25', 'the-general'),
  ('It Happened One Night',   '1934-03-10', 'it-happened-one-night'),
  ('The Red Shoes',           '1948-04-14', 'the-red-shoes'),
  ('North by Northwest',      '1959-05-20', 'north-by-northwest'),
  ('Midnight Cowboy',         '1969-06-16', 'midnight-cowboy'),
  ('Network',                 '1976-07-14', 'network'),
  ('Who Framed Roger Rabbit', '1988-08-20', 'who-framed-roger-rabbit'),
  ('Fight Club',              '1999-09-15', 'fight-club'),
  ('Little Miss Sunshine',    '2006-10-15', 'little-miss-sunshine'),
  ('Inception',               '2010-11-17', 'inception'),
  ('Barbie',                  '2023-12-15', 'barbie')
) AS v(title, printed_date, slug)
ON CONFLICT (printed_year) DO NOTHING;
