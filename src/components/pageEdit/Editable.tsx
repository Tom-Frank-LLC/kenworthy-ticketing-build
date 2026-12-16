import { createElement, useLayoutEffect, useRef, type ElementType } from 'react';
import { RichText } from '@/components/RichText';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { cn } from '@/lib/utils';

/**
 * The editable slots of a page, for on-page editing (lib/pageEdit.ts).
 *
 * Each renders exactly what the page rendered before when not editing, and an
 * editor in the same place and the same typography when editing, outlined so
 * staff can see what on the page is editable. `label` names the slot for
 * screen readers and on the outline, since the editor has no visible <label>.
 */

const OUTLINE = 'rounded-sm outline-dashed outline-1 outline-offset-4 outline-accent';

/**
 * `editKey`, while editing, marks the editor with `data-copy-key` so the page
 * can tell which of its fields are on screen and list the rest
 * (SiteCopyPage's "Also on this page").
 */

/** A heading or other single line of plain text. */
export function EditableText({
  as = 'p',
  editing,
  value,
  onChange,
  label,
  className,
  editKey,
}: {
  as?: ElementType;
  editing: boolean;
  value: string;
  onChange: (v: string) => void;
  label: string;
  className?: string;
  editKey?: string;
}) {
  if (!editing) {
    return value.trim() ? createElement(as, { className }, value) : null;
  }
  return createElement(as, { className }, <HeadingField value={value} onChange={onChange} label={label} editKey={editKey} />);
}

/**
 * The text box for a heading, inside the real element (an <h1> stays an
 * <h1>) and styled by it: font, size, colour, case, tracking and alignment
 * are all inherited. Preflight resets an input's font and colour to inherit
 * but not its `text-transform` or `font-style` (an italic paragraph lost its
 * italics while being edited), which is why those are set here.
 *
 * A textarea, not an input, because a long title wraps on a phone and an
 * input would cut it off. It grows to fit and refuses line breaks, since a
 * heading is one line of copy that the browser wraps.
 */
function HeadingField({
  value,
  onChange,
  label,
  editKey,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  editKey?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={label}
      title={label}
      data-copy-key={editKey}
      value={value}
      onChange={e => onChange(e.target.value.replace(/[\r\n]+/g, ' '))}
      onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
      className={cn(
        'block w-full resize-none overflow-hidden bg-transparent',
        '[text-transform:inherit] [letter-spacing:inherit] [text-align:inherit] [line-height:inherit] [font-style:inherit]',
        'focus:outline-2 focus:outline-solid',
        OUTLINE,
      )}
    />
  );
}

/** A block of formatted copy (paragraphs, bold, lists, links). */
export function EditableRichText({
  editing,
  value,
  onChange,
  label,
  className,
  keepLastWords,
  editKey,
}: {
  editing: boolean;
  value: string;
  onChange: (html: string) => void;
  label: string;
  editKey?: string;
  /** The typography the page renders this copy with; the editor uses it too. */
  className?: string;
  keepLastWords?: boolean;
}) {
  if (!editing) {
    return <RichText html={value} className={className} keepLastWords={keepLastWords} />;
  }
  return (
    <div data-copy-key={editKey}>
      <p className="mb-1 text-left font-sans text-xs uppercase tracking-wider text-accent">{label}</p>
      <RichTextEditor
        aria-label={label}
        rows={2}
        value={value}
        onChange={onChange}
        placeholder="Empty: this part of the page is hidden."
        className="bg-background"
        contentClassName={className}
      />
    </div>
  );
}
