import { createElement, type ElementType, type ReactNode } from 'react';
import { EditableRichText, EditableText } from '@/components/pageEdit/Editable';
import { useSiteCopyContext } from '@/components/siteCopy/context';
import { ListEditor } from '@/components/siteCopy/ListEditor';
import { fillTokens, parseList, stringifyList, type CopyListItem, type CopyPage } from '@/lib/siteCopy';

/**
 * One editable piece of a page's copy, by its key in the page's registry
 * entry (src/content/copy/<page>.ts). Renders exactly the element and classes
 * the page used before; in edit mode it becomes an editor in the same place
 * and typography (components/pageEdit/Editable).
 *
 * `from` names the page's shared copy page instead of its own (see
 * SiteCopyPage's `shared`).
 *
 * An unknown key throws: a typo would otherwise ship as missing words.
 * src/content/copy/registry.test.ts also checks every key used in the source.
 */

export function useField(k: string, from?: CopyPage) {
  const ctx = useSiteCopyContext();
  const page = from ?? ctx.page;
  if (page.id !== ctx.page.id && page.id !== ctx.shared.id) {
    throw new Error(`Copy page "${page.id}" is not this page's own or shared copy.`);
  }
  const field = page.fields[k];
  if (!field) throw new Error(`No copy field "${k}" on page "${page.id}".`);
  const nsKey = `${page.id}/${k}`;
  return { ctx, field, nsKey, value: ctx.values[nsKey] ?? field.default };
}

function tokenHint(tokens: Record<string, string> | undefined): string {
  if (!tokens) return '';
  return ` (keep ${Object.entries(tokens)
    .map(([k, what]) => `{${k}} for ${what}`)
    .join(', ')})`;
}

/**
 * A heading or other one line of plain text. `vars` fills the field's
 * placeholders, e.g. vars={{ name }} for "Get in touch with {name}"; while
 * editing, the placeholders show as written so they can be kept.
 */
export function Copy({
  k,
  from,
  as = 'span',
  className,
  vars,
}: {
  k: string;
  from?: CopyPage;
  as?: ElementType;
  className?: string;
  vars?: Record<string, string>;
}) {
  const { ctx, field, nsKey, value } = useField(k, from);
  if (field.kind !== 'text') throw new Error(`Copy field "${k}" is not plain text: use <CopyRich>, <CopyList> or <CopyImage>.`);
  return (
    <EditableText
      as={as}
      editing={ctx.editing}
      value={ctx.editing ? value : fillTokens(value, vars)}
      onChange={(v) => ctx.set(nsKey, v)}
      label={field.label + tokenHint(field.tokens)}
      className={className}
      editKey={nsKey}
    />
  );
}

/** A block of formatted copy: paragraphs, bold, lists, links. */
export function CopyRich({
  k,
  from,
  className,
  keepLastWords,
}: {
  k: string;
  from?: CopyPage;
  className?: string;
  keepLastWords?: boolean;
}) {
  const { ctx, field, nsKey, value } = useField(k, from);
  if (field.kind !== 'html') throw new Error(`Copy field "${k}" is not formatted text: use <Copy> or <CopyList>.`);
  return (
    <EditableRichText
      editing={ctx.editing}
      value={value}
      onChange={(v) => ctx.set(nsKey, v)}
      label={field.label}
      className={className}
      keepLastWords={keepLastWords}
      editKey={nsKey}
    />
  );
}

/**
 * A list admins can add to, remove from and reorder: a roster, a set of
 * bullets. The page draws each entry with `renderItem`, inside `as` (a <ul> by
 * default) with `className`. While editing, the list becomes an editor in its
 * place, one row per entry.
 */
export function CopyList({
  k,
  from,
  as = 'ul',
  className,
  renderItem,
}: {
  k: string;
  from?: CopyPage;
  as?: ElementType;
  className?: string;
  renderItem: (item: CopyListItem, index: number) => ReactNode;
}) {
  const { ctx, field, nsKey, value } = useField(k, from);
  if (field.kind !== 'list') throw new Error(`Copy field "${k}" is not a list.`);
  const items = parseList(value, field);
  if (ctx.editing) {
    return <ListEditor field={field} items={items} onChange={(next) => ctx.set(nsKey, stringifyList(next, field))} editKey={nsKey} />;
  }
  if (items.length === 0) return null;
  return createElement(as, { className }, items.map((item, i) => renderItem(item, i)));
}

/**
 * A text field's current wording as a string, for places that are not visible
 * text: a link's address, an image's alt, a button built from parts. Edited
 * where the same field also shows as <Copy>, or else in the page's "Also on
 * this page" panel while editing.
 */
export function useCopy(k: string, from?: CopyPage): string {
  return useField(k, from).value;
}
