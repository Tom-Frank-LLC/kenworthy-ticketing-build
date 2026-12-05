import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatShowtime } from '@/lib/datetime';
import {
  formatCents,
  normalisePassSalesRow,
  passDisplayName,
  passSalesPeriods,
  passSalesTotals,
  type PassSalesRow,
} from '@/lib/passSales';

/**
 * Passes sold, by where they were sold, read from the platform's copy of
 * Square. See src/lib/passSales.ts for why this and not film_pass_orders.
 *
 * Mounted inside a CollapsibleSection, which renders children only once
 * opened, so the query runs when someone looks rather than on every visit to
 * the tab.
 */
export function PassSalesSection() {
  const periods = useMemo(() => passSalesPeriods(new Date().getFullYear()), []);
  const [period, setPeriod] = useState(periods[0].value);
  const [rows, setRows] = useState<PassSalesRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const p = periods.find(x => x.value === period) ?? periods[0];
    setLoading(true);
    const { data, error } = await supabase.rpc('square_pass_sales', { p_from: p.from, p_to: p.to });
    if (error) {
      // Surfaced, not swallowed: an empty table that is really a failed
      // query would say "no passes sold".
      setError(error.message);
      setRows([]);
    } else {
      setError(null);
      setRows(((data ?? []) as unknown as Record<string, unknown>[]).map(normalisePassSalesRow));
    }
    setLoading(false);
  }, [period, periods]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = passSalesTotals(rows);
  // Invoices and payment links are rare for passes; a column of zeros is noise.
  const showLink = totals.payment_link > 0;
  const showInvoice = totals.invoice > 0;

  const dateSpan = (r: PassSalesRow) => {
    if (!r.first_sale || !r.last_sale) return 'refunds only';
    // A venue-local date: midday Pacific (20:00 UTC) names the same day in
    // the venue's zone whatever the browser's zone is.
    const a = formatShowtime(`${r.first_sale}T20:00:00Z`, 'MMM d, yyyy');
    const b = formatShowtime(`${r.last_sale}T20:00:00Z`, 'MMM d, yyyy');
    return a === b ? a : `${a} – ${b}`;
  };

  return (
    <Card className="glass">
      <CardContent className="p-4 space-y-4">
        <p className="text-sm text-muted-foreground">
          Every pass sale Square recorded: rung on the register, bought on Square Online, paid by
          payment link or bought on this website. Updated every 5 minutes. Net sales are before tax,
          after discounts, less refunds.
        </p>

        <div className="space-y-2 max-w-xs">
          <Label htmlFor="pass-sales-period">Period</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger id="pass-sales-period">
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
            <p className="text-sm text-destructive">Could not load pass sales — {error}</p>
            <Button size="sm" variant="outline" onClick={load}>Retry</Button>
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No pass sales in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-muted-foreground border-b">
                <tr>
                  <th scope="col" className="text-left font-medium py-2 pr-3">Pass</th>
                  <th scope="col" className="text-right font-medium py-2 px-3">Sold</th>
                  <th scope="col" className="text-right font-medium py-2 px-3">Register</th>
                  <th scope="col" className="text-right font-medium py-2 px-3">Square Online</th>
                  <th scope="col" className="text-right font-medium py-2 px-3">Website</th>
                  {showLink && <th scope="col" className="text-right font-medium py-2 px-3">Payment link</th>}
                  {showInvoice && <th scope="col" className="text-right font-medium py-2 px-3">Invoice</th>}
                  <th scope="col" className="text-right font-medium py-2 px-3">Refunded</th>
                  <th scope="col" className="text-right font-medium py-2 pl-3">Net sales</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.item_id} className="border-b border-border/50 align-top">
                    <td className="py-2 pr-3">
                      <span className="block break-words">{passDisplayName(r.item_name)}</span>
                      <span className="block text-xs text-muted-foreground">{dateSpan(r)}</span>
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-medium">{r.sold.toLocaleString()}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{r.register.toLocaleString()}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{r.square_online.toLocaleString()}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{r.website.toLocaleString()}</td>
                    {showLink && <td className="py-2 px-3 text-right tabular-nums">{r.payment_link.toLocaleString()}</td>}
                    {showInvoice && <td className="py-2 px-3 text-right tabular-nums">{r.invoice.toLocaleString()}</td>}
                    <td className="py-2 px-3 text-right tabular-nums">{r.refunded ? r.refunded.toLocaleString() : '—'}</td>
                    <td className="py-2 pl-3 text-right tabular-nums">{formatCents(r.net_sales_cents)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="font-medium">
                <tr>
                  <th scope="row" className="text-left py-2 pr-3">Total</th>
                  <td className="py-2 px-3 text-right tabular-nums">{totals.sold.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{totals.register.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{totals.square_online.toLocaleString()}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{totals.website.toLocaleString()}</td>
                  {showLink && <td className="py-2 px-3 text-right tabular-nums">{totals.payment_link.toLocaleString()}</td>}
                  {showInvoice && <td className="py-2 px-3 text-right tabular-nums">{totals.invoice.toLocaleString()}</td>}
                  <td className="py-2 px-3 text-right tabular-nums">{totals.refunded ? totals.refunded.toLocaleString() : '—'}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{formatCents(totals.net_sales_cents)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
