import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { EditPageBar } from '@/components/pageEdit/EditPageBar';
import { SiteCopyContext, type SiteCopyContextValue } from '@/components/siteCopy/context';
import { usePageEditing, type PageEditing } from '@/lib/pageEdit';
import { NO_COPY, copyChanges, defaultValues, namespaced, slice, type CopyPage, type CopyValues } from '@/lib/siteCopy';
import { saveSiteCopy, siteImageSrcSet, siteImageUrl, useCanEditSiteCopy, useSiteCopy } from '@/lib/siteCopyStore';

// The editors for words not on screen, and through them the photo editor and
// its crop tool. Only an admin who has pressed Edit page ever sees them, so
// they load then, not with every public page.
const FieldEditor = lazy(() => import('@/components/siteCopy/FieldEditor').then((m) => ({ default: m.FieldEditor })));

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
 *
 * While editing, any field that is not on screen is listed under the page in
 * an "Also on this page" panel: words that only show in some situations (a
 * message after a form is sent, an empty list, the festival season), on other
 * screen sizes, or not as text at all (a page title LegalDoc takes as a
 * string). That makes every field editable from its page, which is what let
 * Admin › Pages › Site copy go (Tom, 16 Dec 2026). "On screen" is read from
 * the DOM: each in-place editor carries `data-copy-key`, and one with no box
 * (display: none, here or in an ancestor) does not count.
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
      ready: live !== undefined,
      imageSrc: siteImageUrl,
      imageSrcSet: siteImageSrcSet,
      set: (nsKey, v) => edit.set(nsKey, v),
    }),
    // edit.set is stable; edit.shown and edit.editing are what change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page, shared, edit.shown, edit.editing, fallback, live !== undefined],
  );

  const rootRef = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreenKeys(rootRef, edit.editing);
  const offScreen = useMemo(() => {
    if (!edit.editing || !onScreen) return [];
    return [page, shared].flatMap((p) =>
      Object.entries(p.fields)
        .filter(([k]) => !onScreen.has(`${p.id}/${k}`))
        .map(([k, field]) => ({ p, k, field, nsKey: `${p.id}/${k}` })),
    );
  }, [edit.editing, onScreen, page, shared]);

  return (
    <SiteCopyContext.Provider value={value}>
      {/* Room under the last words for the floating bar while editing. While
          editing, links do not navigate: a heading or button label inside a
          link would otherwise leave the page (and the draft) on the first
          click into it. Link checks defaultPrevented, as does the browser. */}
      <div
        ref={rootRef}
        className={edit.editing && offScreen.length === 0 ? 'pb-28' : undefined}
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
      {offScreen.length > 0 && (
        <section aria-labelledby="copy-offscreen-heading" className="container max-w-3xl pb-32 pt-10">
          <div className="space-y-6 rounded-md border border-dashed border-accent bg-card p-5">
            <div className="space-y-1 text-left font-sans">
              <h2 id="copy-offscreen-heading" className="font-display text-xl uppercase tracking-wide">
                Also on this page
              </h2>
              <p className="text-sm text-muted-foreground">
                Words that aren’t on screen right now: some show only in certain situations (after a form is sent,
                when a list is empty, out of season) or on other screen sizes, and some aren’t shown as text at all.
                They save with the rest of the page.
              </p>
            </div>
            <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
              {offScreen.map(({ p, k, field, nsKey }) => (
                <FieldEditor
                  key={nsKey}
                  page={p}
                  k={k}
                  field={field}
                  value={value.values[nsKey] ?? field.default}
                  onChange={(v) => value.set(nsKey, v)}
                />
              ))}
            </Suspense>
          </div>
        </section>
      )}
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

/**
 * The namespaced keys of the copy editors inside `root` that are on screen,
 * kept current while editing: as parts of the page appear and disappear, and
 * as the window is resized across a breakpoint. Null when not editing.
 */
function useOnScreenKeys(root: RefObject<HTMLElement>, editing: boolean): ReadonlySet<string> | null {
  const [keys, setKeys] = useState<ReadonlySet<string> | null>(null);
  // Layout effect: measured before paint, so entering edit mode does not
  // flash every field in the panel for a frame.
  useLayoutEffect(() => {
    const el = root.current;
    if (!editing || !el) {
      setKeys(null);
      return;
    }
    const measure = () => {
      const next = new Set<string>();
      el.querySelectorAll<HTMLElement>('[data-copy-key]').forEach((node) => {
        if (node.dataset.copyKey && node.getClientRects().length > 0) next.add(node.dataset.copyKey);
      });
      setKeys((prev) => (prev && prev.size === next.size && [...next].every((k) => prev.has(k)) ? prev : next));
    };
    measure();
    const observer = new MutationObserver(measure);
    observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [root, editing]);
  return keys;
}
