import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatShowtime, venueDayKey } from '@/lib/datetime';
import {
  admissionPeriods,
  HOW_LABEL,
  normaliseAdmissionLine,
  shortAdmissionName,
  summariseAdmissions,
  type AdmissionLine,
} from '@/lib/doorAdmissions';

/**
 * Pass holders admitted at the door, from the Square copy, and the lines that
 * could not be placed on a showing automatically. See src/lib/doorAdmissions.ts.
 *
 * Mounted inside a CollapsibleSection, which renders children only once
 * opened, so the query runs when someone looks.
 */

interface NearbyShowing {
  id: string;
  start_time: string;
  title: string;
}

const NOT_A_SHOWING = '__none__';
const lineKey = (l: AdmissionLine) => `${l.order_id}:${l.line_uid}`;

export function DoorAdmissionsSection() {
  const periods = useMemo(() => admissionPeriods(venueDayKey(new Date())), []);
  const [period, setPeriod] = useState(periods[0].value);
  const [lines, setLines] = useState<AdmissionLine[]>([]);
  const [nearby, setNearby] = useState<NearbyShowing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const p = periods.find(x => x.value === period) ?? periods[0];
    setLoading(true);
    const { data, error } = await supabase.rpc('square_door_admission_review', { p_from: p.from, p_to: p.to });
    if (error) {
      // Surfaced: an empty list that is really a failed query would read as
      // "nothing to place".
      setError(error.message);
      setLines([]);
      setLoading(false);
      return;
    }
    const rows = ((data ?? []) as Record<string, unknown>[]).map(normaliseAdmissionLine);
    setError(null);
    setLines(rows);

    // Showings near the lines waiting for one, for the picker: the same day
    // either side, which is all the review offers.
    const waiting = rows.filter(r => r.how === null);
    if (waiting.length) {
      const times = waiting.map(r => Date.parse(r.rung_at));
      const from = new Date(Math.min(...times) - 12 * 3600_000).toISOString();
      const to = new Date(Math.max(...times) + 12 * 3600_000).toISOString();
      const { data: shows, error: showsError } = await supabase
        .from('showings')
        .select('id, start_time, cancelled_at, movies(title), events(title), live_performances(title)')
        .gte('start_time', from)
        .lte('start_time', to)
        .is('cancelled_at', null)
        .order('start_time');
      if (showsError) toast.error('Could not load the showings to choose from');
      setNearby(
        ((shows ?? []) as any[]).map(s => ({
          id: s.id,
          start_time: s.start_time,
          title: s.movies?.title ?? s.events?.title ?? s.live_performances?.title ?? 'Untitled',
        })),
      );
    } else {
      setNearby([]);
    }
    setLoading(false);
  }, [period, periods]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = summariseAdmissions(lines);
  const waiting = lines.filter(l => l.how === null);
  const decided = lines.filter(l => l.how === 'staff' || l.how === 'dismissed');

  const optionsFor = (l: AdmissionLine) => {
    const t = Date.parse(l.rung_at);
    return nearby
      .filter(s => Math.abs(Date.parse(s.start_time) - t) <= 12 * 3600_000)
      .sort((a, b) => Math.abs(Date.parse(a.start_time) - t) - Math.abs(Date.parse(b.start_time) - t));
  };

  const save = async (l: AdmissionLine) => {
    const picked = choice[lineKey(l)];
    if (!picked) return;
    setBusy(lineKey(l));
    const { data, error } = await supabase
      .from('square_admission_assignments')
      .upsert(
        { order_id: l.order_id, line_uid: l.line_uid, showing_id: picked === NOT_A_SHOWING ? null : picked },
        { onConflict: 'order_id,line_uid' },
      )
      .select('order_id');
    setBusy(null);
    // A write RLS refuses returns no error and no row.
    if (error || !data || (data as unknown[]).length !== 1) {
      toast.error(error?.message || 'That was not saved.');
      return;
    }
    toast.success(picked === NOT_A_SHOWING ? 'Set aside as not a showing' : 'Placed on the showing');
    load();
  };

  const undo = async (l: AdmissionLine) => {
    setBusy(lineKey(l));
    const { data, error } = await supabase
      .from('square_admission_assignments')
      .delete()
      .eq('order_id', l.order_id)
      .eq('line_uid', l.line_uid)
      .select('order_id');
    setBusy(null);
    if (error || !data || (data as unknown[]).length !== 1) {
      toast.error(error?.message || 'That was not undone.');
      return;
    }
    load();
  };

  const rung = (l: AdmissionLine) => formatShowtime(l.rung_at, 'EEE MMM d, yyyy h:mm a');
  const passLabel = (l: AdmissionLine) =>
    shortAdmissionName(l.item_name) + (l.variation_name && l.variation_name !== 'Regular' ? ` (${l.variation_name})` : '');

  return (
    <Card className="glass">
      <CardContent className="p-4 space-y-4">
        <p className="text-sm text-muted-foreground">
          Pass holders let in at the door, rung on the Square register as “Redeemed”. Each is placed
          on the showing it was for: the one in the same order as a ticket, or the one starting
          within 2 hours after or 1 hour before it was rung. These count as attendance on the
          ticket-holder list, not as tickets sold, so seats left to sell are unchanged.
        </p>

        <div className="space-y-2 max-w-xs">
          <Label htmlFor="door-admissions-period">Period</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger id="door-admissions-period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {periods.map(p => (
                <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        ) : error ? (
          <div className="space-y-2">
            <p className="text-sm text-destructive">Could not load door admissions — {error}</p>
            <Button size="sm" variant="outline" onClick={load}>Retry</Button>
          </div>
        ) : lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">No pass admissions rung in this period.</p>
        ) : (
          <>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Admitted, placed</dt>
                <dd className="text-lg font-medium tabular-nums">{summary.placed.toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{HOW_LABEL.window}</dt>
                <dd className="tabular-nums">{summary.window.toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{HOW_LABEL.exact} / by staff</dt>
                <dd className="tabular-nums">{summary.exact.toLocaleString()} / {summary.staff.toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Needs a show</dt>
                <dd className="tabular-nums font-medium">{summary.needsShow.toLocaleString()}</dd>
              </div>
            </dl>

            <section aria-labelledby="door-admissions-waiting" className="space-y-2">
              <h4 id="door-admissions-waiting" className="font-medium">Needs a show ({waiting.length})</h4>
              {waiting.length === 0 ? (
                <p className="text-sm text-muted-foreground">Every admission in this period is placed.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-xs uppercase text-muted-foreground border-b">
                      <tr>
                        <th scope="col" className="text-left font-medium py-2 pr-3">Rung</th>
                        <th scope="col" className="text-left font-medium py-2 px-3">Pass</th>
                        <th scope="col" className="text-right font-medium py-2 px-3">People</th>
                        <th scope="col" className="text-left font-medium py-2 pl-3">Showing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {waiting.map(l => {
                        const k = lineKey(l);
                        const options = optionsFor(l);
                        const selectId = `door-admission-${k}`;
                        return (
                          <tr key={k} className="border-b border-border/50 align-top">
                            <td className="py-2 pr-3 whitespace-nowrap">{rung(l)}</td>
                            <td className="py-2 px-3">{passLabel(l)}</td>
                            <td className="py-2 px-3 text-right tabular-nums">{l.admitted.toLocaleString()}</td>
                            <td className="py-2 pl-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <label htmlFor={selectId} className="sr-only">Showing for {passLabel(l)} rung {rung(l)}</label>
                                <Select value={choice[k] ?? ''} onValueChange={v => setChoice(c => ({ ...c, [k]: v }))}>
                                  <SelectTrigger id={selectId} className="w-64">
                                    <SelectValue placeholder="Choose…" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {options.map(s => (
                                      <SelectItem key={s.id} value={s.id}>
                                        {formatShowtime(s.start_time, 'MMM d h:mm a')} · {s.title}
                                      </SelectItem>
                                    ))}
                                    <SelectItem value={NOT_A_SHOWING}>Not a showing (set aside)</SelectItem>
                                  </SelectContent>
                                </Select>
                                <Button size="sm" disabled={!choice[k] || busy === k} onClick={() => save(l)}>
                                  Save
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {decided.length > 0 && (
              <section aria-labelledby="door-admissions-decided" className="space-y-2">
                <h4 id="door-admissions-decided" className="font-medium">Placed or set aside by staff ({decided.length})</h4>
                <ul className="space-y-1 text-sm">
                  {decided.map(l => (
                    <li key={lineKey(l)} className="flex flex-wrap items-center gap-2">
                      <span>
                        {rung(l)} · {passLabel(l)} × {l.admitted} →{' '}
                        {l.how === 'dismissed'
                          ? 'not a showing'
                          : `${l.showing_title ?? 'showing'}${l.showing_start ? `, ${formatShowtime(l.showing_start, 'MMM d h:mm a')}` : ''}`}
                      </span>
                      <Button size="sm" variant="outline" className="h-7" disabled={busy === lineKey(l)} onClick={() => undo(l)}>
                        Undo
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
