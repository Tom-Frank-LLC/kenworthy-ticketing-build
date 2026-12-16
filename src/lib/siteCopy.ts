/**
 * Site copy: the headings, paragraphs and photographs of the public pages,
 * editable by admins without a deploy (Tom, 10 Dec 2026; photos 16 Dec).
 *
 * Each page declares its copy once, in src/content/copy/<page>.ts: every field
 * with a label (what the editor calls it), a kind (a one-line heading, or a
 * block of formatted text) and its original wording. The page renders fields
 * with <Copy> / <CopyRich> (components/siteCopy) inside <SiteCopyPage>.
 *
 * The `site_copy` table (20261210220358) holds only the fields admins have
 * changed. What a page shows is the original wording with those rows laid
 * over it, so:
 *   - a page never goes blank when the table cannot be read (it shows the
 *     originals, and editing is switched off so they cannot overwrite edits);
 *   - "Restore original" is deleting the row;
 *   - saving a field back to its original wording deletes the row too, so a
 *     later improvement to the original in code reaches the page.
 *
 * Admins edit it on the page itself, with the "Edit page" button. Words that
 * are not on screen are listed under the page while editing (SiteCopyPage),
 * so every field is reachable from its page. Admin › Pages › Site copy, a
 * second editor listing every page, was removed on 16 Dec 2026 (Tom). Saving
 * goes through saveSiteCopy (lib/siteCopyStore.ts, which holds everything that touches the
 * database; this file is pure, so components and tests can use it freely).
 */

export type CopyKind = 'text' | 'html' | 'list' | 'image';

/** One column of a list entry, e.g. a board member's name. */
export interface CopyListColumn {
  key: string;
  label: string;
}

export interface CopyField {
  /** What the editors call this field, e.g. "Hero heading". */
  label: string;
  /**
   * `text`: one line or paragraph of plain text (headings, labels).
   * `html`: formatted paragraphs.
   * `list`: entries admins can add, remove and reorder (a roster, bullets);
   * each entry has the `columns` below. Stored as a JSON array of objects.
   * `image`: a photograph (a page's hero). The original is bundled with the
   * site and drawn by the page, so `default` is '' and means "the original";
   * a replacement is stored as JSON (see CopyImageValue).
   */
  kind: CopyKind;
  /** The original wording. Plain text, editor HTML for `html`, a JSON array for `list` (see listDefault), '' for `image`. */
  default: string;
  /**
   * The page breaks if this is left empty (a heading another element points
   * at, a bullet, text after a price), so the editors refuse to save it empty.
   * Most fields can be emptied, which hides them. For a list: every entry
   * needs every column filled.
   */
  required?: boolean;
  /** `list` only: what each entry is made of. */
  columns?: CopyListColumn[];
  /**
   * `text` only: placeholders the page fills in, e.g. `{ name: 'the
   * coordinator’s name' }` for "Get in touch with {name}". The editors show
   * them so an admin knows to keep them.
   */
  tokens?: Record<string, string>;
  /**
   * `image` only: the photograph is background texture and the page gives it
   * no alt text (alt=""), so a replacement needs none either. Otherwise a
   * replacement must be described, since the original was.
   */
  decorative?: boolean;
}

/**
 * The point of a replacement photograph that must stay in view when a band
 * crops it, as percentages across and down (0–100). Drawn as CSS
 * `object-position: x% y%`, which lines up that point of the photo with the
 * same point of the band, so it is on screen at every width: the band is wide
 * on a desktop and taller than wide on a phone, and crops different sides.
 */
export interface ImageFocus {
  x: number;
  y: number;
}

export const CENTRE: ImageFocus = { x: 50, y: 50 };

/**
 * The first version (16 Dec 2026, before the focus point) stored one of three
 * positions. Read so a row written then still shows as it did.
 */
const LEGACY_POSITIONS: Record<string, ImageFocus> = {
  top: { x: 50, y: 0 },
  center: { x: 50, y: 50 },
  bottom: { x: 50, y: 100 },
};

/** A replacement photograph, as stored in an `image` field's row. */
export interface CopyImageValue {
  /** Object path in the site-images bucket. */
  path: string;
  /** What the photograph shows, for screen readers. '' for a decorative field. */
  alt: string;
  focus: ImageFocus;
}

const pct = (n: unknown): number | null =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null;

/** The CSS for a focus point. */
export function focusCss(f: ImageFocus): string {
  return `${f.x}% ${f.y}%`;
}

/**
 * An `image` field's replacement, or null for the original ('' or anything
 * malformed: a bad row shows the original rather than a broken image).
 */
export function parseImage(value: string): CopyImageValue | null {
  if (!value) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.path !== 'string' || !r.path) return null;
  let focus = CENTRE;
  const f = r.focus as Record<string, unknown> | undefined;
  if (f && typeof f === 'object' && pct(f.x) !== null && pct(f.y) !== null) {
    focus = { x: pct(f.x)!, y: pct(f.y)! };
  } else if (typeof r.position === 'string' && r.position in LEGACY_POSITIONS) {
    focus = LEGACY_POSITIONS[r.position];
  }
  return { path: r.path, alt: typeof r.alt === 'string' ? r.alt : '', focus };
}

/** Store a replacement, in the same key order every time so an unchanged one compares equal. */
export function stringifyImage(img: CopyImageValue): string {
  return JSON.stringify({ path: img.path, alt: img.alt, focus: { x: pct(img.focus.x) ?? 50, y: pct(img.focus.y) ?? 50 } });
}

export type CopyListItem = Record<string, string>;

/** A list's original entries, written as data in the registry and stored as JSON. */
export function listDefault(items: CopyListItem[]): string {
  return JSON.stringify(items);
}

/**
 * A list field's entries. Anything malformed (hand-edited row, a column the
 * registry no longer has) is dropped or blanked rather than breaking the page.
 */
export function parseList(value: string, field: CopyField): CopyListItem[] {
  const columns = field.columns ?? [];
  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
    .map((r) => Object.fromEntries(columns.map((c) => [c.key, typeof r[c.key] === 'string' ? (r[c.key] as string) : ''])));
}

/** Store a list's entries, in the same key order every time so an unchanged list compares equal. */
export function stringifyList(items: CopyListItem[], field: CopyField): string {
  const columns = field.columns ?? [];
  return JSON.stringify(items.map((it) => Object.fromEntries(columns.map((c) => [c.key, it[c.key] ?? '']))));
}

/** Put a text field's placeholders in, e.g. "{name}" → "Jordan". Unknown placeholders are left as written. */
export function fillTokens(text: string, vars: Record<string, string> | undefined): string {
  if (!vars) return text;
  return text.replace(/\{([a-z_]+)\}/g, (m, k: string) => (Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : m));
}

export interface CopyPage {
  /** Stored in `site_copy.page`. Lowercase letters, digits and hyphens. */
  id: string;
  /** The page's name in the admin list. */
  title: string;
  /** Where the page is, for "Open page". */
  path: string;
  /** Keyed by `site_copy.key`: lowercase, digits, dots, hyphens, underscores. */
  fields: Record<string, CopyField>;
}

export type CopyValues = Record<string, string>;

/** A page with no fields: what SiteCopyPage uses when a page has no shared copy. */
export const NO_COPY: CopyPage = { id: 'none', title: '', path: '/', fields: {} };

/**
 * One page's values, and a page's shared copy's values, held together while
 * editing. Keys are `<page id>/<field key>`; `/` cannot appear in either part.
 */
export function namespaced(page: CopyPage, values: CopyValues): CopyValues {
  const out: CopyValues = {};
  for (const [k, v] of Object.entries(values)) out[`${page.id}/${k}`] = v;
  return out;
}

/** The inverse of namespaced, for one page. */
export function slice(page: CopyPage, values: CopyValues): CopyValues {
  const out: CopyValues = {};
  const prefix = `${page.id}/`;
  for (const [k, v] of Object.entries(values)) if (k.startsWith(prefix)) out[k.slice(prefix.length)] = v;
  return out;
}

/** The original wording of every field on a page. */
export function defaultValues(page: CopyPage): CopyValues {
  const out: CopyValues = {};
  for (const [k, f] of Object.entries(page.fields)) out[k] = f.default;
  return out;
}

/** The originals with the stored rows laid over them. Rows for fields the page no longer has are ignored. */
export function mergeCopy(page: CopyPage, rows: { key: string; value: string }[]): CopyValues {
  const out = defaultValues(page);
  for (const r of rows) if (Object.prototype.hasOwnProperty.call(page.fields, r.key)) out[r.key] = r.value;
  return out;
}

export interface CopyChanges {
  /** Fields to write, with their new wording. */
  upsert: { key: string; value: string }[];
  /** Fields whose row should go: back to the original wording. */
  remove: string[];
}

/**
 * What saving `next` over `live` must do. Only fields that changed are
 * touched. A field set to its original wording is removed rather than stored,
 * when it has a row; when it has none there is nothing to do.
 */
export function copyChanges(page: CopyPage, live: CopyValues, next: CopyValues, stored: ReadonlySet<string>): CopyChanges {
  const upsert: CopyChanges['upsert'] = [];
  const remove: string[] = [];
  for (const [key, field] of Object.entries(page.fields)) {
    const value = next[key] ?? field.default;
    if (value === live[key]) continue;
    if (value === field.default) {
      if (stored.has(key)) remove.push(key);
    } else {
      upsert.push({ key, value });
    }
  }
  return { upsert, remove };
}


/** Text with the tags taken out, to tell whether a formatted block is really empty. */
function visibleText(value: string): string {
  return value.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
}

/**
 * Why `changes` cannot be saved, or null if they can: a required field left
 * empty. A sentence for an admin, naming the field as the editors label it.
 */
export function copyProblem(page: CopyPage, changes: CopyChanges): string | null {
  for (const c of changes.upsert) {
    const field = page.fields[c.key];
    if (!field) continue;
    if (field.kind !== 'image' && !field.required) continue;
    if (field.kind === 'image') {
      const img = parseImage(c.value);
      if (!img) return `“${field.label}”: the new photo didn’t upload. Choose it again, or restore the original.`;
      if (!field.decorative && !img.alt.trim()) return `“${field.label}”: describe the new photo for people who can’t see it.`;
      continue;
    }
    if (field.kind === 'list') {
      const items = parseList(c.value, field);
      const columns = field.columns ?? [];
      const blank = items.findIndex((it) => columns.some((col) => !it[col.key]?.trim()));
      if (blank >= 0) return `“${field.label}”, entry ${blank + 1}: fill in every box, or remove the entry.`;
    } else if (!visibleText(c.value)) {
      return `“${field.label}” can’t be empty. Restore the original or write something.`;
    }
  }
  return null;
}
