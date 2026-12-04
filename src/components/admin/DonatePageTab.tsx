import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { CollapsibleSection } from './CollapsibleSection';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { toast } from 'sonner';
import { HandHeart, Save, Loader2, ExternalLink } from 'lucide-react';
import { DONATE_COPY_FIELDS, type DonatePageCopy } from '@/lib/donatePage';

/**
 * Pages > Donate: the wording on /donate.
 *
 * Four blocks of the single donate_page_content row. The donation form itself
 * (amounts, fields, the Donate button) is not edited here.
 */
const BLOCKS: { field: keyof DonatePageCopy; label: string; hint: string; rows: number }[] = [
  {
    field: 'intro_html',
    label: 'Intro',
    hint: 'Under the "Keep the Marquee Lit" heading, above the form.',
    rows: 5,
  },
  {
    field: 'mail_html',
    label: 'Mailing address',
    hint: 'Under "Or Mail Your Support".',
    rows: 3,
  },
  {
    field: 'ways_html',
    label: 'Additional ways to support',
    hint: 'Under "Additional Ways to Support". Put each way in bold, then its details; bullet lists work.',
    rows: 10,
  },
  {
    field: 'closing_html',
    label: 'Closing line',
    hint: 'The line at the bottom of the page, under a thin rule.',
    rows: 3,
  },
];

const EMPTY: DonatePageCopy = { intro_html: '', mail_html: '', ways_html: '', closing_html: '' };

export default function DonatePageTab() {
  const [copy, setCopy] = useState<DonatePageCopy>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('donate_page_content')
      .select(DONATE_COPY_FIELDS.join(', '))
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        // Refuse to edit on a failed load: saving over a row we never read
        // would replace the live wording with blanks.
        if (error || !data) {
          setLoadFailed(true);
          if (error) toast.error(error.message);
        } else {
          const row = data as unknown as Record<keyof DonatePageCopy, string | null>;
          setCopy({
            intro_html: row.intro_html ?? '',
            mail_html: row.mail_html ?? '',
            ways_html: row.ways_html ?? '',
            closing_html: row.closing_html ?? '',
          });
        }
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  async function save() {
    setSaving(true);
    // The row is seeded by the migration and there is no INSERT policy, so this
    // is an UPDATE. .select() because a write RLS refuses comes back as 204 with
    // no error, which reads as success.
    const { data, error } = await supabase
      .from('donate_page_content')
      .update({ ...copy })
      .eq('id', true)
      .select('id');
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    if (!data?.length) { toast.error('Nothing was saved: you do not have permission to edit this page.'); return; }
    toast.success('Donate page updated');
  }

  return (
    <div className="space-y-4">
      <CollapsibleSection id="pages.donate.copy" title="Donate page" icon={HandHeart} defaultOpen>
        <p className="font-serif text-sm text-muted-foreground">
          The wording on{' '}
          <a href="/donate" target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">
            /donate <ExternalLink className="inline h-3 w-3" aria-hidden />
          </a>
          . Leave a block empty to hide that part of the page. The donation form and its amounts
          are not edited here.
        </p>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : loadFailed ? (
          <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm">
            Couldn't load the donate page text, so it can't be edited right now. Try reloading.
          </p>
        ) : (
          <>
            {BLOCKS.map(b => (
              <div key={b.field} className="space-y-1">
                <Label htmlFor={`donate-${b.field}`}>{b.label}</Label>
                <p className="text-xs text-muted-foreground">{b.hint}</p>
                <RichTextEditor
                  id={`donate-${b.field}`}
                  aria-label={b.label}
                  rows={b.rows}
                  value={copy[b.field]}
                  onChange={html => setCopy(c => ({ ...c, [b.field]: html }))}
                />
              </div>
            ))}
            <Button onClick={save} disabled={saving}>
              {saving
                ? <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                : <Save className="h-4 w-4 mr-1" />}
              Save donate page
            </Button>
          </>
        )}
      </CollapsibleSection>
    </div>
  );
}
