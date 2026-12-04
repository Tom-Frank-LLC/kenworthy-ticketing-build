import { Loader2, Pencil, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PageEditing } from '@/lib/pageEdit';

/**
 * The floating control for on-page editing: "Edit page" for signed-in staff,
 * then Save and Cancel while editing. Renders nothing for anyone else; the
 * caller decides that with `useCanEditPages()`.
 *
 * Fixed to the bottom of the screen so it is reachable wherever on the page
 * the text being edited is. The page adds bottom padding while editing (see
 * Donate) so the bar never covers the last words.
 */
export function EditPageBar<T>({
  edit,
  available,
  unavailableReason,
}: {
  edit: PageEditing<T>;
  /** False when there is nothing safe to edit (still loading, or a fallback). */
  available: boolean;
  /** Shown instead of the button when `available` is false and loading is over. */
  unavailableReason?: string;
}) {
  return (
    <div
      role="region"
      aria-label="Page editing"
      className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 pointer-events-none"
    >
      <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-md border border-border bg-card px-3 py-2 shadow-lg">
        {!edit.editing ? (
          available ? (
            <Button type="button" size="sm" onClick={edit.start}>
              <Pencil className="h-4 w-4 mr-1" aria-hidden /> Edit page
            </Button>
          ) : (
            unavailableReason && (
              <p className="text-sm text-muted-foreground">{unavailableReason}</p>
            )
          )
        ) : (
          <>
            <p className="text-sm text-foreground">
              Editing this page. Changes go live when you save.
            </p>
            {edit.error && (
              <p role="alert" className="w-full rounded-sm bg-destructive px-2 py-1 text-sm text-destructive-foreground">
                {edit.error}
              </p>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={edit.cancel} disabled={edit.saving}>
              <X className="h-4 w-4 mr-1" aria-hidden /> Cancel
            </Button>
            <Button type="button" size="sm" onClick={() => void edit.save()} disabled={edit.saving || !edit.dirty}>
              {edit.saving
                ? <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden />
                : <Save className="h-4 w-4 mr-1" aria-hidden />}
              Save
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
