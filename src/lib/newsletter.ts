/**
 * Newsletters: read at /newsletter, offered once in a popup on the home page.
 * BRIEF-newsletter-popup.md.
 *
 * Stored exactly as Today's Program is (src/lib/showProgram.ts): page images in
 * a public bucket, the PDF beside them, one row live.
 */
import { venueDayKey } from '@/lib/datetime';

export const NEWSLETTER_BUCKET = 'newsletters';
export const NEWSLETTER_PATH = '/newsletter';

/** The columns the public reads (and the only ones anon is granted). */
export const NEWSLETTER_PUBLIC_COLUMNS =
  'id, title, pdf_path, pages, is_live, popup, popup_until, popup_eyebrow, popup_heading, popup_description, read_label';

export const DEFAULT_READ_LABEL = 'Read the letter';

/** The database defaults (20261217194745), for the admin's "put the original back". */
export const DEFAULT_POPUP_EYEBROW = 'From the Kenworthy';
export const DEFAULT_POPUP_DESCRIPTION = 'Our letter to the community, {pages} pages.';

/** The line under the popup's heading, with {pages} filled in. Empty: not shown. */
export function popupDescription(text: string, pages: number): string {
  return text.replace(/\{pages\}/g, String(pages)).trim();
}

/** The popup's heading: its own wording, or the title when none was set. */
export function popupHeading(n: { title: string; popup_heading: string | null }): string {
  return n.popup_heading?.trim() || n.title;
}

/**
 * "Don't show this again" remembers the newsletter's id, not a flag: next
 * year's letter is a new id, so a visitor who dismissed this one is asked
 * once about the next.
 */
const DISMISSED_KEY = 'kenworthy:newsletter-dismissed';
/**
 * Closing without the tick still stops the popup for the rest of the visit.
 * Without this, every click back to the home page would ask again, which is
 * the nuisance the checkbox exists to prevent.
 */
const SEEN_THIS_VISIT_KEY = 'kenworthy:newsletter-seen';

export interface PopupCandidate {
  id: string;
  is_live: boolean;
  popup: boolean;
  popup_until: string | null;
  pageCount: number;
}

/**
 * Whether the home page should offer this newsletter now.
 *
 * `popup_until` is inclusive and a date in the theatre's time zone: "until
 * 31 January" means through the last evening of the 31st in Moscow, not until
 * 4 pm that day as UTC would make it.
 */
export function popupDue(
  n: PopupCandidate | null,
  opts: { now?: Date; dismissedId: string | null; seenId: string | null },
): boolean {
  if (!n || !n.is_live || !n.popup || n.pageCount === 0) return false;
  if (n.popup_until && venueDayKey(opts.now ?? new Date()) > n.popup_until) return false;
  if (opts.dismissedId === n.id || opts.seenId === n.id) return false;
  return true;
}

// Storage can be missing or throw (private windows, blocked site data). Every
// read falls back to "not dismissed", which at worst asks once more.
function read(store: () => Storage, key: string): string | null {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
}

function write(store: () => Storage, key: string, value: string) {
  try {
    store().setItem(key, value);
  } catch {
    /* nothing to do: the popup simply asks again next time */
  }
}

export const popupMemory = {
  dismissedId: () => read(() => window.localStorage, DISMISSED_KEY),
  seenId: () => read(() => window.sessionStorage, SEEN_THIS_VISIT_KEY),
  /** Called on every close. `forever` is the checkbox. */
  remember(id: string, forever: boolean) {
    write(() => window.sessionStorage, SEEN_THIS_VISIT_KEY, id);
    if (forever) write(() => window.localStorage, DISMISSED_KEY, id);
  },
};
