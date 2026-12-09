import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Ticket, Plus, Pencil, Trash2, Save, X, Loader2 } from 'lucide-react';
import { PosterUpload } from '@/components/admin/PosterUpload';
import {
  CENTENNIAL_TICKET_COLUMNS,
  TICKET_ASPECT,
  type CentennialTicketRow,
} from '@/components/history/CentennialTicket';

/**
 * Admin control for the Centennial Series tickets on /history
 * (`centennial_tickets`, 20261209204923). Each ticket has a title, the date
 * printed on it, and front and back art. The page places it by the printed
 * year, beside that year's milestone or on a row of its own, so changing the
 * date moves it. One ticket per year; the database refuses a second.
 *
 * New art goes through the crop editor at the tickets' 4:9 shape, so it lines
 * up inside the gold frame like the originals.
 */

type Draft = {
  id: string | null;
  title: string;
  printed_date: string;
  front_url: string;
  back_url: string;
};

const EMPTY: Draft = { id: null, title: '', printed_date: '', front_url: '', back_url: '' };

/** 600 px wide is 1.25x the original art and about 3.5x the widest the page shows a ticket. */
const TICKET_CROP = { aspect: TICKET_ASPECT, maxWidth: 600 };

export function CentennialTicketsEditor() {
  const [rows, setRows] = useState<CentennialTicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from('centennial_tickets')
      .select(CENTENNIAL_TICKET_COLUMNS)
      // Newest first, like the timeline.
      .order('printed_date', { ascending: false });
    if (error) toast.error(error.message);
    setRows((data as CentennialTicketRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function save() {
    if (!draft) return;
    const title = draft.title.trim();
    if (!title) return void toast.error('The ticket needs the film’s title.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.printed_date)) return void toast.error('Enter the date printed on the ticket.');
    if (!draft.front_url.trim()) return void toast.error('Add the front of the ticket.');
    if (!draft.back_url.trim()) return void toast.error('Add the back of the ticket.');

    const row = {
      title,
      printed_date: draft.printed_date,
      front_url: draft.front_url.trim(),
      back_url: draft.back_url.trim(),
    };
    setSaving(true);
    // .select(): a write RLS refuses comes back 204 with no error.
    const { data, error } = draft.id
      ? await supabase.from('centennial_tickets').update(row).eq('id', draft.id).select('id')
      : await supabase.from('centennial_tickets').insert(row).select('id');
    setSaving(false);
    if (error) {
      if (error.code === '23505') {
        const year = draft.printed_date.slice(0, 4);
        toast.error(`There is already a ticket for ${year}. Edit that one to replace it, or delete it first.`);
      } else {
        toast.error(error.message);
      }
      return;
    }
    if (!data?.length) return void toast.error('Nothing was saved — editing the timeline is admin-only.');
    toast.success(draft.id ? 'Ticket updated' : 'Ticket added');
    setDraft(null);
    await load();
  }

  async function remove(t: CentennialTicketRow) {
    if (!window.confirm(`Delete the ${t.title} ticket (${t.printed_date.slice(0, 4)}) from the timeline?`)) return;
    const { data, error } = await supabase.from('centennial_tickets').delete().eq('id', t.id).select('id');
    if (error) return void toast.error(error.message);
    if (!data?.length) return void toast.error('Nothing was deleted — editing the timeline is admin-only.');
    toast.success('Ticket deleted');
    if (draft?.id === t.id) setDraft(null);
    await load();
  }

  const form = draft && (
    <Card className="glass border-primary/40">
      <CardHeader>
        <CardTitle className="font-display text-lg">{draft.id ? 'Edit ticket' : 'New ticket'}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label htmlFor="ct-title">Film</Label>
            <Input id="ct-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="ct-date">Date printed on the ticket</Label>
            <Input
              id="ct-date"
              type="date"
              value={draft.printed_date}
              onChange={(e) => setDraft({ ...draft, printed_date: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1">Its year decides where the ticket sits on the timeline.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <PosterUpload
            currentUrl={draft.front_url}
            onUrlChange={(url) => setDraft((d) => (d ? { ...d, front_url: url } : d))}
            folder="history/tickets"
            label="Front"
            previewClassName="w-28 aspect-[4/9]"
            alt="Ticket front preview"
            crop={TICKET_CROP}
          />
          <PosterUpload
            currentUrl={draft.back_url}
            onUrlChange={(url) => setDraft((d) => (d ? { ...d, back_url: url } : d))}
            folder="history/tickets"
            label="Back"
            previewClassName="w-28 aspect-[4/9]"
            alt="Ticket back preview"
            crop={TICKET_CROP}
          />
        </div>
        <div className="flex gap-2">
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
            Save
          </Button>
          <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>
            <X className="h-4 w-4 mr-1" /> Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <Card className="glass">
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
        <CardTitle className="font-display flex items-center gap-2">
          <Ticket className="h-5 w-5" /> Centennial Series tickets
        </CardTitle>
        <Button size="sm" onClick={() => setDraft({ ...EMPTY })} disabled={!!draft && !draft.id}>
          <Plus className="h-4 w-4 mr-1" /> Add ticket
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-sm text-muted-foreground">
          The tickets on the timeline, each in the year printed on it, with that year’s films beside it. One ticket per year.
        </p>
        {draft && !draft.id && form}
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!loading && !rows.length && <p className="text-sm text-muted-foreground">No tickets yet.</p>}
        {rows.map((t) => (
          <div key={t.id} className="space-y-2">
            <div className="flex items-center gap-3 rounded-md bg-secondary/40 px-3 py-2">
              <div className="w-8 aspect-[4/9] shrink-0 overflow-hidden rounded bg-secondary">
                <img src={t.front_url} alt="" className="w-full h-full object-cover" />
              </div>
              <Badge variant="outline" className="font-display">{t.printed_date.slice(0, 4)}</Badge>
              <span className="truncate flex-1 min-w-0">{t.title}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setDraft({ id: t.id, title: t.title, printed_date: t.printed_date, front_url: t.front_url, back_url: t.back_url })
                }
                aria-label={`Edit ${t.title} ticket`}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => remove(t)} aria-label={`Delete ${t.title} ticket`}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            {draft?.id === t.id && form}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
