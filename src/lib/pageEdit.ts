import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { needsCode } from '@/lib/mfa';

/**
 * Editing a public page where it appears, instead of in an admin tab.
 *
 * Dec 2026: the admin "Pages" editors meant staff changed words in one place
 * and checked them in another. On-page editing puts a floating "Edit page"
 * button on the public page for signed-in staff. Pressing it turns the page's
 * copy into editors that look like the page, Save writes it live, and Cancel
 * throws the changes away. Donate is the first page built this way; the
 * other Pages tabs move over one at a time.
 *
 * The button is signage, not a lock: the table's RLS (`has_role(..., 'staff')`,
 * which also requires two-step sign-in) is what decides whether a save lands,
 * and every save checks that a row actually came back.
 */

/**
 * Whether this visitor gets the "Edit page" button: staff, admin or
 * superadmin, with their two-step sign-in complete. The same test MfaGate
 * applies before a staff screen. A session still owing its code would see
 * every save refused by `has_role`, so it is not offered the button at all.
 */
export function useCanEditPages(): boolean {
  const { isStaff, loading, mfa, mfaRequired } = useAuth();
  if (loading || !isStaff) return false;
  if (needsCode(mfa)) return false;
  if (mfaRequired && mfa.verifiedFactors.length === 0) return false;
  return true;
}

export interface PageEditing<T> {
  /** Whether the page is in edit mode. */
  editing: boolean;
  /** The copy to show: the draft while editing, the live copy otherwise. */
  shown: T | undefined;
  /** Change one field of the draft. */
  set: <K extends keyof T>(field: K, value: T[K]) => void;
  /** Whether the draft differs from what is live. */
  dirty: boolean;
  saving: boolean;
  /** Why the last save failed, until the next attempt. */
  error: string | null;
  start: () => void;
  cancel: () => void;
  save: () => Promise<void>;
}

/**
 * Edit state for one page's copy.
 *
 * `live` is what the page currently shows, `undefined` while loading.
 * `editable` is false when that copy is not the stored row (a fallback shown
 * because the row could not be read): editing a fallback and saving it would
 * overwrite the real wording with the built-in one. `persist` writes the draft
 * and throws with a sentence for staff on failure; `onSaved` then shows it.
 */
export function usePageEditing<T extends object>({
  live,
  editable,
  persist,
  onSaved,
}: {
  live: T | undefined;
  editable: boolean;
  persist: (draft: T) => Promise<void>;
  onSaved: (saved: T) => void;
}): PageEditing<T> {
  const [draft, setDraft] = useState<T | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = draft !== null;

  const dirty =
    editing && live !== undefined &&
    (Object.keys(draft) as (keyof T)[]).some(k => draft[k] !== live[k]);

  // A reload or closed tab with unsaved edits asks first. (Leaving through an
  // in-app link does not: this app's BrowserRouter has no navigation blocker.)
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const start = useCallback(() => {
    if (!editable || live === undefined) return;
    setError(null);
    setDraft({ ...live });
  }, [editable, live]);

  const cancel = useCallback(() => {
    setError(null);
    setDraft(null);
  }, []);

  const set = useCallback(<K extends keyof T>(field: K, value: T[K]) => {
    setDraft(d => (d ? { ...d, [field]: value } : d));
  }, []);

  const save = useCallback(async () => {
    if (!draft || saving) return;
    setSaving(true);
    setError(null);
    try {
      await persist(draft);
      onSaved(draft);
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nothing was saved. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [draft, saving, persist, onSaved]);

  return { editing, shown: draft ?? live, set, dirty, saving, error, start, cancel, save };
}
