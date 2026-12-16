import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { CopyField, CopyListItem } from '@/lib/siteCopy';

/**
 * The editor for a `list` copy field: one row per entry, a box per column,
 * and buttons to move an entry up or down, remove it, or add one. Used in
 * place on the page (CopyList) and in the page's "Also on this page" panel.
 *
 * Plain controls on a plain panel rather than the page's own styling: a
 * roster card or a bullet has no room for row buttons, and this is a form.
 */
export function ListEditor({
  field,
  items,
  onChange,
  editKey,
}: {
  field: CopyField;
  items: CopyListItem[];
  onChange: (next: CopyListItem[]) => void;
  /** Marks the editor as on screen (see EditableText's editKey). */
  editKey?: string;
}) {
  const columns = field.columns ?? [];
  const blank = (): CopyListItem => Object.fromEntries(columns.map((c) => [c.key, '']));
  const move = (i: number, by: number) => {
    const next = [...items];
    const [it] = next.splice(i, 1);
    next.splice(i + by, 0, it);
    onChange(next);
  };

  return (
    <div
      role="group"
      aria-label={field.label}
      data-copy-key={editKey}
      className="rounded-md border border-dashed border-accent bg-background p-3 text-left font-sans text-sm space-y-2"
    >
      <p className="text-xs uppercase tracking-wider text-accent">{field.label}</p>
      {items.length === 0 && <p className="text-muted-foreground">No entries: this list is hidden on the page.</p>}
      <ol className="space-y-2">
        {items.map((item, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <span className="w-6 text-right text-xs text-muted-foreground" aria-hidden>
              {i + 1}.
            </span>
            {columns.map((c) => (
              <Input
                key={c.key}
                aria-label={`${c.label}, entry ${i + 1}`}
                placeholder={c.label}
                value={item[c.key] ?? ''}
                onChange={(e) => onChange(items.map((it, j) => (j === i ? { ...it, [c.key]: e.target.value } : it)))}
                className="h-9 min-w-[10rem] flex-1"
              />
            ))}
            <div className="flex gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 w-9 p-0"
                disabled={i === 0}
                onClick={() => move(i, -1)}
                aria-label={`Move entry ${i + 1} up`}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 w-9 p-0"
                disabled={i === items.length - 1}
                onClick={() => move(i, 1)}
                aria-label={`Move entry ${i + 1} down`}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 w-9 p-0"
                onClick={() => onChange(items.filter((_, j) => j !== i))}
                aria-label={`Remove entry ${i + 1}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, blank()])}>
        <Plus className="h-4 w-4 mr-1" /> Add {columns.length === 1 ? columns[0].label.toLowerCase() : 'entry'}
      </Button>
    </div>
  );
}
