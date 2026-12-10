import type { ElementType } from 'react';
import { EditableRichText, EditableText } from '@/components/pageEdit/Editable';
import { useSiteCopyContext } from '@/components/siteCopy/context';

/**
 * One editable piece of a page's copy, by its key in the page's registry
 * entry (src/content/copy/<page>.ts). Renders exactly the element and classes
 * the page used before; in edit mode it becomes an editor in the same place
 * and typography (components/pageEdit/Editable).
 *
 * An unknown key throws: a typo would otherwise ship as missing words.
 * src/content/copy/registry.test.ts also checks every key used in the source.
 */

function useField(k: string) {
  const ctx = useSiteCopyContext();
  const field = ctx.page.fields[k];
  if (!field) throw new Error(`No copy field "${k}" on page "${ctx.page.id}".`);
  return { ctx, field, value: ctx.values[k] ?? field.default };
}

/** A heading or other one line of plain text. */
export function Copy({ k, as = 'span', className }: { k: string; as?: ElementType; className?: string }) {
  const { ctx, field, value } = useField(k);
  if (field.kind !== 'text') throw new Error(`Copy field "${k}" is formatted text: use <CopyRich>.`);
  return (
    <EditableText
      as={as}
      editing={ctx.editing}
      value={value}
      onChange={(v) => ctx.set(k, v)}
      label={field.label}
      className={className}
    />
  );
}

/** A block of formatted copy: paragraphs, bold, lists, links. */
export function CopyRich({ k, className, keepLastWords }: { k: string; className?: string; keepLastWords?: boolean }) {
  const { ctx, field, value } = useField(k);
  if (field.kind !== 'html') throw new Error(`Copy field "${k}" is plain text: use <Copy>.`);
  return (
    <EditableRichText
      editing={ctx.editing}
      value={value}
      onChange={(v) => ctx.set(k, v)}
      label={field.label}
      className={className}
      keepLastWords={keepLastWords}
    />
  );
}

/**
 * A field's current wording as a string, for places that are not visible
 * text: an image's alt, a placeholder, a button built from parts. It is
 * edited from Admin › Pages › Site copy, since there is nothing on the page to
 * click.
 */
export function useCopy(k: string): string {
  return useField(k).value;
}
