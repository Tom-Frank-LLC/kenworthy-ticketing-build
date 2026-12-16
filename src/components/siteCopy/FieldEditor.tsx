import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { ImageFieldEditor } from '@/components/siteCopy/ImageFieldEditor';
import { ListEditor } from '@/components/siteCopy/ListEditor';
import { parseList, stringifyList, type CopyField, type CopyPage } from '@/lib/siteCopy';

/**
 * One copy field as a form control, for words that are not on screen to be
 * edited in place: the page's "Also on this page" panel (SiteCopyPage).
 * Until Dec 2026 this was a row of Admin › Pages › Site copy, which Tom
 * removed in favour of editing on the page.
 */
export function FieldEditor({
  page,
  k,
  field,
  value,
  onChange,
}: {
  page: CopyPage;
  k: string;
  field: CopyField;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = `copy-${page.id}-${k}`;
  if (field.kind === 'image') {
    return <ImageFieldEditor page={page} k={k} field={field} value={value} onChange={onChange} />;
  }
  const isOriginal = value === field.default;
  return (
    <div className="space-y-1.5 text-left font-sans">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor={field.kind === 'list' ? undefined : id}>{field.label}</Label>
        {!isOriginal && (
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => onChange(field.default)}>
            <RotateCcw className="h-3 w-3 mr-1" /> Restore original
          </Button>
        )}
      </div>
      {field.kind === 'list' ? (
        <ListEditor field={field} items={parseList(value, field)} onChange={(next) => onChange(stringifyList(next, field))} />
      ) : field.kind === 'text' && field.default.length <= 80 ? (
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : field.kind === 'text' ? (
        // A paragraph of plain text: a box that shows all of it. Still one
        // paragraph on the page, so line breaks are turned into spaces.
        <Textarea
          id={id}
          rows={Math.min(8, Math.max(2, Math.ceil(value.length / 90)))}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[\r\n]+/g, ' '))}
        />
      ) : (
        <RichTextEditor
          aria-label={field.label}
          rows={3}
          value={value}
          onChange={onChange}
          placeholder="Empty: this part of the page is hidden."
        />
      )}
      {field.tokens && (
        <p className="text-xs text-muted-foreground">
          Keep{' '}
          {Object.entries(field.tokens).map(([t, what], i) => (
            <span key={t}>
              {i > 0 && ', '}
              <code className="font-mono">{`{${t}}`}</code> for {what}
            </span>
          ))}
          : the page fills it in.
        </p>
      )}
      {field.kind !== 'list' &&
        !value.replace(/<[^>]*>/g, '').trim() &&
        (field.required ? (
          <p className="text-xs" role="alert">
            This one can’t be empty: the page needs it. Restore the original or write something.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">Empty: this part of the page is hidden.</p>
        ))}
    </div>
  );
}
