import { useCallback, useMemo, type ReactNode } from 'react';
import { EditPageBar } from '@/components/pageEdit/EditPageBar';
import { SiteCopyContext, type SiteCopyContextValue } from '@/components/siteCopy/context';
import { usePageEditing, type PageEditing } from '@/lib/pageEdit';
import { copyChanges, defaultValues, type CopyPage, type CopyValues } from '@/lib/siteCopy';
import { saveSiteCopy, useCanEditSiteCopy, useSiteCopy } from '@/lib/siteCopyStore';

/**
 * Wraps a public page whose copy comes from the registry (lib/siteCopy.ts).
 *
 * Supplies the copy to every <Copy> inside it, however deep, and, for admins,
 * the floating "Edit page" bar (the same one Donate uses). While loading, the
 * originals show, so the page never flashes empty; the stored edits replace
 * them a moment later.
 */
export function SiteCopyPage({ page, children }: { page: CopyPage; children: ReactNode }) {
  const copy = useSiteCopy(page);
  const canEdit = useCanEditSiteCopy();
  const { values: live, stored, applySaved } = copy;

  const persist = useCallback(
    async (draft: CopyValues) => {
      if (!live) throw new Error('The page is still loading. Try again in a moment.');
      await saveSiteCopy(page, copyChanges(page, live, draft, stored));
    },
    [page, live, stored],
  );
  const onSaved = useCallback(
    (saved: CopyValues) => {
      if (live) applySaved(saved, copyChanges(page, live, saved, stored));
    },
    [page, live, stored, applySaved],
  );

  const edit: PageEditing<CopyValues> = usePageEditing<CopyValues>({
    live,
    editable: copy.fromDatabase,
    persist,
    onSaved,
  });

  const fallback = useMemo(() => defaultValues(page), [page]);
  const value = useMemo<SiteCopyContextValue>(
    () => ({
      page,
      values: edit.shown ?? fallback,
      editing: edit.editing,
      set: (key, v) => edit.set(key, v),
    }),
    // edit.set is stable; edit.shown and edit.editing are what change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page, edit.shown, edit.editing, fallback],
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
          available={copy.values !== undefined && copy.fromDatabase}
          unavailableReason={
            copy.values !== undefined && !copy.fromDatabase
              ? 'The saved wording could not be loaded, so editing is off. Reload to try again.'
              : undefined
          }
        />
      )}
    </SiteCopyContext.Provider>
  );
}
