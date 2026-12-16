-- Site images: the photographs on the public pages, swappable by admins.
--
-- Tom, 16 Dec 2026: "add the photos to the 'edit page' function, so that a
-- page's images (headers, etc) can also be swapped out by staff." Site copy
-- (20261210220358) already lets admins edit a page's words in place; a photo
-- is one more field in the same table. The `site_copy` row for an image holds
-- a small JSON value: the object path in this bucket, its alt text and which
-- part of the frame to keep in view. No row means the photograph bundled with
-- the site, so "Restore original" is deleting the row, as it is for words.
--
-- The bucket is public: these are hero photographs on public pages, served by
-- URL (and resized by the render endpoint). Public buckets serve files without
-- a SELECT policy, and anon must not be able to list storage (surface.sql, 8),
-- so the only SELECT policy is for admins, whom Storage's remove() needs.
--
-- Images only, 10 MB, declared at creation: an unconstrained public bucket
-- would serve an SVG carrying <script> (see 20260828030114_featured_slides).
--
-- Admin, not staff, matches site_copy's writer: has_role(_, 'admin') admits
-- superadmin and requires two-step sign-in.

INSERT INTO storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
VALUES (
  'site-images', 'site-images', true,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
  10485760
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      allowed_mime_types = EXCLUDED.allowed_mime_types,
      file_size_limit = EXCLUDED.file_size_limit;

CREATE POLICY "Admins can read site image objects"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'site-images' AND (SELECT public.has_role(auth.uid(), 'admin'::app_role)));

CREATE POLICY "Admins can upload site images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'site-images' AND (SELECT public.has_role(auth.uid(), 'admin'::app_role)));

CREATE POLICY "Admins can delete site images"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'site-images' AND (SELECT public.has_role(auth.uid(), 'admin'::app_role)));
