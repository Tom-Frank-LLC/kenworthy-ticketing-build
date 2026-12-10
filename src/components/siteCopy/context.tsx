import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { defaultValues, type CopyPage, type CopyValues } from '@/lib/siteCopy';

/**
 * What <Copy>, <CopyRich> and useCopy read. Kept apart from SiteCopyPage, which
 * talks to the database, so a page's components can be rendered on their own
 * (in tests, with SiteCopyStatic) without the Supabase client.
 */
export interface SiteCopyContextValue {
  page: CopyPage;
  /** What to render: the draft while editing, else the live copy (originals while loading). */
  values: CopyValues;
  editing: boolean;
  set: (key: string, value: string) => void;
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
export function SiteCopyStatic({ page, children }: { page: CopyPage; children: ReactNode }) {
  const value = useMemo<SiteCopyContextValue>(
    () => ({ page, values: defaultValues(page), editing: false, set: () => {} }),
    [page],
  );
  return <SiteCopyContext.Provider value={value}>{children}</SiteCopyContext.Provider>;
}
