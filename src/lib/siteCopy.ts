/**
 * Site copy: the headings and paragraphs of the public pages, editable by
 * admins without a deploy (Tom, 10 Dec 2026).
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
 * Two editors write here: the "Edit page" button on the page itself, and
 * Admin › Pages › Site copy, which lists every page's fields. Both use
 * saveSiteCopy (lib/siteCopyStore.ts, which holds everything that touches the
 * database; this file is pure, so components and tests can use it freely).
 */

export type CopyKind = 'text' | 'html' | 'list';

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
   */
  kind: CopyKind;
  /** The original wording. Plain text, editor HTML for `html`, a JSON array for `list` (see listDefault). */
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
    if (!field?.required) continue;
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
