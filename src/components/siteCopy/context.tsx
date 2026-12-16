import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { NO_COPY, defaultValues, namespaced, type CopyPage, type CopyValues } from '@/lib/siteCopy';

/**
 * What <Copy>, <CopyRich>, <CopyList> and useCopy read. Kept apart from
 * SiteCopyPage, which talks to the database, so a page's components can be
 * rendered on their own (in tests, with SiteCopyStatic) without the Supabase
 * client.
 *
 * A page has its own copy and may also show one shared copy page: Volunteer
 * and Hiring both show the volunteering duties and coordinator, which live in
 * one place so an edit on either page changes both. A field names the shared
 * page with `from`.
 */
export interface SiteCopyContextValue {
  page: CopyPage;
  shared: CopyPage;
  /** Namespaced (`<page id>/<key>`): the draft while editing, else the live copy (originals while loading). */
  values: CopyValues;
  editing: boolean;
  /**
   * Whether `values` includes the stored edits (or the read failed and the
   * originals are all there is). False for the moment the page is loading.
   * Words show the originals meanwhile; a photograph waits, so a replaced
   * hero does not flash the old one first.
   */
  ready: boolean;
  /**
   * A replacement photo's URL at a width, and its srcset. Supplied by
   * SiteCopyPage, which holds the Supabase client, so this file and the
   * components that read it stay free of it.
   */
  /** With no width, the uploaded file itself. */
  imageSrc: (path: string, width?: number) => string;
  imageSrcSet: (path: string) => string;
  /** Set a namespaced value. */
  set: (nsKey: string, value: string) => void;
}

export const SiteCopyContext = createContext<SiteCopyContextValue | null>(null);

/**
 * The page's copy. Throws outside a provider, so a field placed on a page that
 * was never wrapped fails in development instead of silently showing nothing.
 */
export function useSiteCopyContext(): SiteCopyContextValue {
  const ctx = useContext(SiteCopyContext);
  if (!ctx) throw new Error('Copy fields must be inside <SiteCopyPage> (or <SiteCopyStatic> in a test).');
  return ctx;
}

/**
 * The original wording only, with no database and no editing. For rendering
 * one of a page's components on its own, as its tests do.
 */
export function SiteCopyStatic({ page, shared = NO_COPY, children }: { page: CopyPage; shared?: CopyPage; children: ReactNode }) {
  const value = useMemo<SiteCopyContextValue>(
    () => ({
      page,
      shared,
      values: { ...namespaced(page, defaultValues(page)), ...namespaced(shared, defaultValues(shared)) },
      editing: false,
      ready: true,
      imageSrc: (path) => path,
      imageSrcSet: () => '',
      set: () => {},
    }),
    [page, shared],
  );
  return <SiteCopyContext.Provider value={value}>{children}</SiteCopyContext.Provider>;
}
