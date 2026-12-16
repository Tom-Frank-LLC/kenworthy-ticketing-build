import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { needsCode } from '@/lib/mfa';
import { copyProblem, defaultValues, mergeCopy, type CopyChanges, type CopyPage, type CopyValues } from '@/lib/siteCopy';

/** Reading and writing `site_copy`, and the photographs in `site-images`. The model and the pure rules are in lib/siteCopy.ts. */

/** Where replacement photographs live (20261216181432_site_images). Public read, admin write. */
export const SITE_IMAGE_BUCKET = 'site-images';

/** Matches the bucket's allowed_mime_types, which is the check that holds; this one only spares a refused upload. */
export const SITE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;

/** The widths the bundled heroes are cut at, so a phone pulls a 768px copy of a replacement too. */
const IMAGE_WIDTHS = [768, 1280, 1920] as const;

/**
 * A replacement photograph at `width`, cut by Supabase's render endpoint (as
 * the festival hero and Backstage are), or the uploaded file itself with no
 * width. Staging's plan has no render endpoint (403 FeatureNotEnabled, 16 Dec
 * 2026; production has it), so CopyImage falls back to the file itself. `resize: 'contain'` because the
 * default 'cover', given only a width, squashes the image to that width and
 * keeps its height (see SilentFilmFestival's thumbUrl).
 */
export function siteImageUrl(path: string, width?: number): string {
  const bucket = supabase.storage.from(SITE_IMAGE_BUCKET);
  if (width === undefined) return bucket.getPublicUrl(path).data.publicUrl;
  return bucket.getPublicUrl(path, { transform: { width, resize: 'contain', quality: 72 } }).data.publicUrl;
}

export function siteImageSrcSet(path: string): string {
  return IMAGE_WIDTHS.map((w) => `${siteImageUrl(path, w)} ${w}w`).join(', ');
}

/**
 * Upload a replacement for one field and return its object path. Nothing on
 * the page points at it until the page is saved; an upload abandoned by
 * Cancel stays in the bucket (cheap, and harmless: nothing links to it).
 */
export async function uploadSiteImage(page: CopyPage, key: string, file: File): Promise<string> {
  if (!(SITE_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new Error('Use a JPEG, PNG, WebP or AVIF photo.');
  }
  if (file.size > 10 * 1024 * 1024) throw new Error('That photo is over 10 MB. Use a smaller copy.');
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const path = `${page.id}/${key}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(SITE_IMAGE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`The photo didn’t upload: ${error.message}`);
  return path;
}

/**
 * Write changes for one page. Throws a sentence for an admin on failure.
 *
 * `.select()` on both writes: a write RLS refuses comes back as success with
 * no rows, so the count of rows back is the proof.
 */
export async function saveSiteCopy(page: CopyPage, changes: CopyChanges, opts: { dryRun?: boolean } = {}): Promise<void> {
  const problem = copyProblem(page, changes);
  if (problem) throw new Error(problem);
  if (opts.dryRun) return;
  if (changes.upsert.length) {
    const { data, error } = await supabase
      .from('site_copy')
      .upsert(changes.upsert.map((c) => ({ page: page.id, key: c.key, value: c.value })), { onConflict: 'page,key' })
      .select('key');
    if (error) throw new Error(error.message);
    if ((data?.length ?? 0) !== changes.upsert.length) throw new Error('Nothing was saved: this account can’t edit site copy.');
  }
  if (changes.remove.length) {
    const { data, error } = await supabase
      .from('site_copy')
      .delete()
      .eq('page', page.id)
      .in('key', changes.remove)
      .select('key');
    if (error) throw new Error(error.message);
    if ((data?.length ?? 0) !== changes.remove.length) throw new Error('Nothing was saved: this account can’t edit site copy.');
  }
}

export interface SiteCopyState {
  /** What the page shows: the originals with any edits over them. `undefined` while loading. */
  values: CopyValues | undefined;
  /** Fields that have a stored edit. */
  stored: ReadonlySet<string>;
  /**
   * Whether the edits could be read. False after a failed read, when the page
   * is showing the originals: those must not be offered for editing, since
   * saving them would overwrite edits the page could not see.
   */
  fromDatabase: boolean;
  /** Show a just-saved version without reading it back. */
  applySaved: (next: CopyValues, changes: CopyChanges) => void;
}

/** One page's copy. */
export function useSiteCopy(page: CopyPage): SiteCopyState {
  const [values, setValues] = useState<CopyValues | undefined>(undefined);
  const [stored, setStored] = useState<ReadonlySet<string>>(() => new Set());
  const [fromDatabase, setFromDatabase] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // A page with no fields (NO_COPY, when a page has no shared copy) has
    // nothing to read.
    if (Object.keys(page.fields).length === 0) {
      setValues({});
      setStored(new Set());
      setFromDatabase(true);
      return;
    }
    supabase
      .from('site_copy')
      .select('key, value')
      .eq('page', page.id)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.error('site_copy:', error);
          setValues(defaultValues(page));
          setStored(new Set());
          setFromDatabase(false);
          return;
        }
        const rows = (data ?? []) as { key: string; value: string }[];
        setValues(mergeCopy(page, rows));
        setStored(new Set(rows.map((r) => r.key)));
        setFromDatabase(true);
      });
    return () => {
      cancelled = true;
    };
  }, [page]);

  const applySaved = useCallback((next: CopyValues, changes: CopyChanges) => {
    setValues(next);
    setStored((s) => {
      const out = new Set(s);
      for (const c of changes.upsert) out.add(c.key);
      for (const k of changes.remove) out.delete(k);
      return out;
    });
  }, []);

  return { values, stored, fromDatabase, applySaved };
}

/**
 * Whether this visitor may edit site copy: admin or superadmin with two-step
 * sign-in complete. Signage only; the table's RLS decides whether a save lands.
 */
export function useCanEditSiteCopy(): boolean {
  const { isAdmin, isSuperadmin, loading, mfa, mfaRequired } = useAuth();
  if (loading || !(isAdmin || isSuperadmin)) return false;
  if (needsCode(mfa)) return false;
  if (mfaRequired && mfa.verifiedFactors.length === 0) return false;
  return true;
}
