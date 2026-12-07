import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { venueDayKey } from '@/lib/datetime';
import {
  formatCents,
  grandTotal,
  groupByBucket,
  normaliseCategoryRow,
  normaliseItemRow,
  salesPeriods,
  type CategoryRow,
  type ItemRow,
} from '@/lib/squareSalesReport';

/**
 * Sales by category, from the platform's copy of Square (src/lib/squareSalesReport.ts).
 * The concession stand first, then tickets, passes, rentals and the rest, for
 * any range back to 2022. A category opens to its items.
 *
 * Mounted inside a CollapsibleSection, which renders children only once
 * opened, so the query runs when someone looks.
 */
export function SalesReportSection() {
  const today = useMemo(() => venueDayKey(new Date()), []);
  const periods = useMemo(() => salesPeriods(today), [today]);
  const [period, setPeriod] = useState('this-month');
  const [custom, setCustom] = useState({ from: today, to: today });
  const range = period === 'custom'
    ? custom
    : (() => { const p = periods.find(x => x.value === period) ?? periods[1]; return { from: p.from, to: p.to }; })();

  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [items, setItems] = useState<{ category: string; rows: ItemRow[]; error: string | null; loading: boolean } | null>(null);

  const load = useCallback(async () => {
    if (!range.from || !range.to || range.from > range.to) {
      setError('Choose a start date on or before the end date.');
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setOpen(null);
    setItems(null);
    const { data, error } = await supabase.rpc('square_sales_by_category', { p_from: range.from, p_to: range.to });
    if (error) {
      // Shown, not swallowed: an empty table that is really a failed query
      // would read as "nothing sold".
      setError(error.message);
      setRows([]);
    } else {
      setError(null);
      setRows(((data ?? []) as unknown as Record<string, unknown>[]).map(normaliseCategoryRow));
    }
    setLoading(false);
  }, [range.from, range.to]);

  useEffect(() => { load(); }, [load]);

  const toggle = async (category: string) => {
    if (open === category) { setOpen(null); return; }
    setOpen(category);
    setItems({ category, rows: [], error: null, loading: true });
    const { data, error } = await supabase.rpc('square_sales_by_item', { p_from: range.from, p_to: range.to, p_category: category });
    setItems({
      category,
      rows: error ? [] : ((data ?? []) as unknown as Record<string, unknown>[]).map(normaliseItemRow),
      error: error?.message ?? null,
      loading: false,
    });
  };

  const groups = groupByBucket(rows);
  const total = grandTotal(rows);
  const cell = 'py-1.5 px-3 text-right tabular-nums';

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Every sale Square recorded, by category: the register, Square Online, invoices, payment links and this
        website. Updated every 5 minutes. Net is before tax, after discounts, less refunds. Items are grouped by
        their category today; Square's own reports use the category an item had when it was sold, so older
        months can split differently there, though the totals agree.
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-2 w-48">
          <Label htmlFor="sales-report-period">Period</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger id="sales-report-period"><SelectValue /></SelectTrigger>
            <SelectContent>
              {periods.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
              <SelectItem value="custom">Choose dates…</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {period === 'custom' && (
          <>
            <div className="space-y-2">
              <Label htmlFor="sales-report-from">From</Label>
              <Input id="sales-report-from" type="date" min="2022-01-01" max={today} value={custom.from}
                onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sales-report-to">To</Label>
              <Input id="sales-report-to" type="date" min="2022-01-01" max={today} value={custom.to}
                onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} />
            </div>
          </>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : error ? (
        <div className="space-y-2" role="alert">
          <p className="text-sm">Could not load sales — {error}</p>
          <Button size="sm" variant="outline" onClick={load}>Retry</Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No sales in this period.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase text-muted-foreground border-b">
              <tr>
                <th scope="col" className="text-left font-medium py-2 pr-3">Category</th>
                <th scope="col" className="text-right font-medium py-2 px-3">Sold</th>
                <th scope="col" className="text-right font-medium py-2 px-3">Gross</th>
                <th scope="col" className="text-right font-medium py-2 px-3">Discounts</th>
                <th scope="col" className="text-right font-medium py-2 px-3">Refunded</th>
                <th scope="col" className="text-right font-medium py-2 pl-3">Net</th>
              </tr>
            </thead>
            {groups.map(g => (
              <tbody key={g.bucket} className="border-b">
                <tr className="font-medium">
                  <th scope="rowgroup" className="text-left py-2 pr-3">{g.label}</th>
                  <td className={cell}>{g.total.quantity.toLocaleString()}</td>
                  <td className={cell}>{formatCents(g.total.gross_cents)}</td>
                  <td className={cell}>{formatCents(g.total.discount_cents)}</td>
                  <td className={cell}>{formatCents(g.total.returned_cents)}</td>
                  <td className={`${cell} pr-0`}>{formatCents(g.total.net_cents)}</td>
                </tr>
                {g.rows.map(r => (
                  <Fragment key={r.category}>
                    <tr className="border-t border-border/40">
                      <th scope="row" className="text-left font-normal py-1.5 pr-3 pl-3">
                        <button
                          type="button"
                          className="flex items-center gap-1 text-left hover:underline"
                          aria-expanded={open === r.category}
                          onClick={() => toggle(r.category)}
                        >
                          {open === r.category
                            ? <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                            : <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />}
                          <span className="break-words">{r.category}</span>
                        </button>
                      </th>
                      <td className={cell}>{r.quantity.toLocaleString()}</td>
                      <td className={cell}>{formatCents(r.gross_cents)}</td>
                      <td className={cell}>{formatCents(r.discount_cents)}</td>
                      <td className={cell}>{formatCents(r.returned_cents)}</td>
                      <td className={`${cell} pr-0`}>{formatCents(r.net_cents)}</td>
                    </tr>
                    {open === r.category && items?.category === r.category && (
                      items.loading ? (
                        <tr><td colSpan={6} className="py-2 pl-9 text-muted-foreground">Loading items…</td></tr>
                      ) : items.error ? (
                        <tr><td colSpan={6} className="py-2 pl-9">Could not load items — {items.error}</td></tr>
                      ) : (
                        <>
                          {items.rows.map(i => (
                            <tr key={i.item_name} className="text-muted-foreground">
                              <td className="py-1 pr-3 pl-9 break-words">{i.item_name}</td>
                              <td className={cell}>{i.quantity.toLocaleString()}</td>
                              <td className={cell}>{formatCents(i.gross_cents)}</td>
                              <td className={cell}>{formatCents(i.discount_cents)}</td>
                              <td className={cell}>{formatCents(i.returned_cents)}</td>
                              <td className={`${cell} pr-0`}>{formatCents(i.net_cents)}</td>
                            </tr>
                          ))}
                          {items.rows.length >= 500 && (
                            <tr><td colSpan={6} className="py-1 pl-9 text-muted-foreground">
                              Showing the 500 largest items. Choose a shorter period to see the rest.
                            </td></tr>
                          )}
                        </>
                      )
                    )}
                  </Fragment>
                ))}
              </tbody>
            ))}
            <tfoot className="font-medium">
              <tr>
                <th scope="row" className="text-left py-2 pr-3">Total</th>
                <td className={cell}>{total.quantity.toLocaleString()}</td>
                <td className={cell}>{formatCents(total.gross_cents)}</td>
                <td className={cell}>{formatCents(total.discount_cents)}</td>
                <td className={cell}>{formatCents(total.returned_cents)}</td>
                <td className={`${cell} pr-0`}>{formatCents(total.net_cents)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
