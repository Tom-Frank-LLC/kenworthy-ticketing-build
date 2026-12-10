import { useCallback, useMemo, type ReactNode } from 'react';
import { EditPageBar } from '@/components/pageEdit/EditPageBar';
import { SiteCopyContext, type SiteCopyContextValue } from '@/components/siteCopy/context';
import { usePageEditing, type PageEditing } from '@/lib/pageEdit';
import { NO_COPY, copyChanges, defaultValues, namespaced, slice, type CopyPage, type CopyValues } from '@/lib/siteCopy';
import { saveSiteCopy, useCanEditSiteCopy, useSiteCopy } from '@/lib/siteCopyStore';

/**
 * Wraps a public page whose copy comes from the registry (lib/siteCopy.ts).
 *
 * Supplies the copy to every <Copy> inside it, however deep, and, for admins,
 * the floating "Edit page" bar (the same one Donate uses). While loading, the
 * originals show, so the page never flashes empty; the stored edits replace
 * them a moment later.
 *
 * `shared` is a second copy page this page also shows (Volunteer and Hiring
 * both show the volunteering duties and coordinator). Its fields are edited in
 * place too, and one Save writes both.
 */
export function SiteCopyPage({
  page,
  shared = NO_COPY,
  children,
}: {
  page: CopyPage;
  shared?: CopyPage;
  children: ReactNode;
}) {
  const own = useSiteCopy(page);
  const other = useSiteCopy(shared);
  const canEdit = useCanEditSiteCopy();

  const live = useMemo<CopyValues | undefined>(
    () => (own.values && other.values ? { ...namespaced(page, own.values), ...namespaced(shared, other.values) } : undefined),
    [page, shared, own.values, other.values],
  );
  const fromDatabase = own.fromDatabase && other.fromDatabase;

  const persist = useCallback(
    async (draft: CopyValues) => {
      if (!own.values || !other.values) throw new Error('The page is still loading. Try again in a moment.');
      // Check both before writing either, so a refused field cannot leave
      // half the edit saved.
      const mine = copyChanges(page, own.values, slice(page, draft), own.stored);
      const theirs = copyChanges(shared, other.values, slice(shared, draft), other.stored);
      await saveSiteCopy(page, mine, { dryRun: true });
      await saveSiteCopy(shared, theirs, { dryRun: true });
      await saveSiteCopy(page, mine);
      await saveSiteCopy(shared, theirs);
    },
    [page, shared, own.values, own.stored, other.values, other.stored],
  );
  const onSaved = useCallback(
    (saved: CopyValues) => {
      if (own.values) own.applySaved(slice(page, saved), copyChanges(page, own.values, slice(page, saved), own.stored));
      if (other.values)
        other.applySaved(slice(shared, saved), copyChanges(shared, other.values, slice(shared, saved), other.stored));
    },
    [page, shared, own, other],
  );

  const edit: PageEditing<CopyValues> = usePageEditing<CopyValues>({
    live,
    editable: fromDatabase,
    persist,
    onSaved,
  });

  const fallback = useMemo(
    () => ({ ...namespaced(page, defaultValues(page)), ...namespaced(shared, defaultValues(shared)) }),
    [page, shared],
  );
  const value = useMemo<SiteCopyContextValue>(
    () => ({
      page,
      shared,
      values: edit.shown ?? fallback,
      editing: edit.editing,
      set: (nsKey, v) => edit.set(nsKey, v),
    }),
    // edit.set is stable; edit.shown and edit.editing are what change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page, shared, edit.shown, edit.editing, fallback],
  );

  return (
    <SiteCopyContext.Provider value={value}>
      {/* Room under the last words for the floating bar while editing. While
          editing, links do not navigate: a heading or button label inside a
          link would otherwise leave the page (and the draft) on the first
          click into it. Link checks defaultPrevented, as does the browser. */}
      <div
        className={edit.editing ? 'pb-28' : undefined}
        onClickCapture={
          edit.editing
            ? (e) => {
                if ((e.target as Element).closest('a')) e.preventDefault();
              }
            : undefined
        }
      >
        {children}
      </div>
      {canEdit && (
        <EditPageBar
          edit={edit}
          available={live !== undefined && fromDatabase}
          unavailableReason={
            own.values !== undefined && other.values !== undefined && !fromDatabase
              ? 'The saved wording could not be loaded, so editing is off. Reload to try again.'
              : undefined
          }
        />
      )}
    </SiteCopyContext.Provider>
  );
}
