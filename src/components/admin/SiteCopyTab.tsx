import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { toast } from 'sonner';
import { ExternalLink, Loader2, RotateCcw, Save, Type } from 'lucide-react';
import { SITE_COPY_PAGES } from '@/content/copy';
import { copyChanges, parseList, stringifyList, type CopyPage, type CopyValues } from '@/lib/siteCopy';
import { ListEditor } from '@/components/siteCopy/ListEditor';
import { saveSiteCopy, useSiteCopy } from '@/lib/siteCopyStore';

/**
 * Admin › Pages › Site copy: every editable field of every page in the copy
 * registry, as a form (Tom asked for this alongside on-page editing, 10 Dec
 * 2026). The same table and the same save as the "Edit page" button, so the
 * two never disagree. Useful for wording that has nothing to click on the
 * page (a hint that only shows on phones, an empty-list message) and for
 * putting a field back to its original wording.
 */
export default function SiteCopyTab() {
  const [pageId, setPageId] = useState(SITE_COPY_PAGES[0]?.id ?? '');
  const page = SITE_COPY_PAGES.find((p) => p.id === pageId);

  return (
    <Card className="glass">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 space-y-0">
        <CardTitle className="font-display flex items-center gap-2">
          <Type className="h-5 w-5" /> Site copy
        </CardTitle>
        <div className="flex items-center gap-2">
          <Label htmlFor="site-copy-page" className="sr-only">
            Page
          </Label>
          <Select value={pageId} onValueChange={setPageId}>
            <SelectTrigger id="site-copy-page" className="w-56">
              <SelectValue placeholder="Choose a page" />
            </SelectTrigger>
            <SelectContent>
              {SITE_COPY_PAGES.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {page && (
            <Button variant="outline" size="sm" asChild>
              <a href={page.path} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4 mr-1" /> Open page
              </a>
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          The headings and text on each public page. You can also edit them on the page itself with the
          &ldquo;Edit page&rdquo; button. Donate is edited on its page; Press and Backstage have their own tabs here.
        </p>
        {page && <PageCopyForm key={page.id} page={page} />}
      </CardContent>
    </Card>
  );
}

function PageCopyForm({ page }: { page: CopyPage }) {
  const { values: live, stored, fromDatabase, applySaved } = useSiteCopy(page);
  const [draft, setDraft] = useState<CopyValues | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (live) setDraft({ ...live });
  }, [live]);

  const changes = useMemo(
    () => (live && draft ? copyChanges(page, live, draft, stored) : { upsert: [], remove: [] }),
    [page, live, draft, stored],
  );
  const dirty = changes.upsert.length + changes.remove.length > 0;

  if (!live || !draft) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!fromDatabase) {
    return (
      <p className="text-sm" role="alert">
        The saved wording could not be loaded, so editing is off. Reload to try again.
      </p>
    );
  }

  async function save(next: CopyValues = draft!) {
    if (!live) return;
    const c = copyChanges(page, live, next, stored);
    if (!c.upsert.length && !c.remove.length) return;
    setSaving(true);
    try {
      await saveSiteCopy(page, c);
      applySaved(next, c);
      toast.success(`${page.title}: saved`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Nothing was saved. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {Object.entries(page.fields).map(([key, field]) => {
        const id = `copy-${page.id}-${key}`;
        const value = draft[key] ?? field.default;
        const isEdited = stored.has(key);
        const isOriginal = value === field.default;
        return (
          <div key={key} className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor={field.kind === 'list' ? undefined : id}>{field.label}</Label>
              {isEdited && <Badge variant="secondary">Edited</Badge>}
              {!isOriginal && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={saving}
                  onClick={() => setDraft((d) => (d ? { ...d, [key]: field.default } : d))}
                >
                  <RotateCcw className="h-3 w-3 mr-1" /> Restore original
                </Button>
              )}
            </div>
            {field.kind === 'list' ? (
              <ListEditor
                field={field}
                items={parseList(value, field)}
                onChange={(next) => setDraft((d) => (d ? { ...d, [key]: stringifyList(next, field) } : d))}
              />
            ) : field.kind === 'text' && field.default.length <= 80 ? (
              <Input id={id} value={value} onChange={(e) => setDraft((d) => (d ? { ...d, [key]: e.target.value } : d))} />
            ) : field.kind === 'text' ? (
              // A paragraph of plain text: a box that shows all of it. Still one
              // paragraph on the page, so line breaks are turned into spaces.
              <Textarea
                id={id}
                rows={Math.min(8, Math.max(2, Math.ceil(value.length / 90)))}
                value={value}
                onChange={(e) => setDraft((d) => (d ? { ...d, [key]: e.target.value.replace(/[\r\n]+/g, ' ') } : d))}
              />
            ) : (
              <RichTextEditor
                aria-label={field.label}
                rows={3}
                value={value}
                onChange={(html) => setDraft((d) => (d ? { ...d, [key]: html } : d))}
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
            {field.kind !== 'list' && !value.replace(/<[^>]*>/g, '').trim() &&
              (field.required ? (
                <p className="text-xs" role="alert">
                  This one can’t be empty: the page needs it. Restore the original or write something.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Empty: this part of the page is hidden.</p>
              ))}
          </div>
        );
      })}
      <div className="sticky bottom-0 flex items-center gap-3 border-t border-border bg-card py-3">
        <Button onClick={() => void save()} disabled={!dirty || saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
          Save {page.title}
        </Button>
        <Button variant="ghost" onClick={() => setDraft({ ...live })} disabled={!dirty || saving}>
          Discard changes
        </Button>
        {dirty && (
          <span className="text-sm text-muted-foreground">
            {changes.upsert.length + changes.remove.length} unsaved change
            {changes.upsert.length + changes.remove.length === 1 ? '' : 's'}
          </span>
        )}
      </div>
    </div>
  );
}
