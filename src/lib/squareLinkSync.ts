import { supabase } from '@/integrations/supabase/client';

/**
 * Bring Square-side sales onto the ticket list before a screen reads it.
 *
 * Calls the `square-link-sync` edge function (BRIEF-rental-will-call,
 * BRIEF-square-sales-import), which reads the Square register, Square Online
 * and payment-link orders Square has changed since its last run, plus these
 * showings' payment-link history, and writes the `tickets` rows for showings
 * whose Square variations we know. A schedule also runs it every 5 minutes;
 * calling it here only makes a list someone is looking at current. Safe to call as often as a screen
 * likes: every imported ticket has a unique Square reference, so a second call
 * adds nothing.
 *
 * Returns null when the sync itself failed. Callers still show what is
 * already on the list; they must not treat a failed sync as "no sales".
 */
export interface SquareLinkSyncResult {
  mapped_showings: number;
  imported: number;
  removed: number;
  refused: { showing_id: string; square_order_id: string; tickets: number; reason: string }[];
  truncated?: boolean;
}

export async function syncSquareLinkSales(showingIds: string[]): Promise<SquareLinkSyncResult | null> {
  if (showingIds.length === 0) return { mapped_showings: 0, imported: 0, removed: 0, refused: [] };
  try {
    const { data, error } = await supabase.functions.invoke('square-link-sync', {
      body: { showing_ids: showingIds.slice(0, 50) },
    });
    if (error || !data?.ok) {
      console.error('square-link-sync failed', error ?? data);
      return null;
    }
    return data as SquareLinkSyncResult;
  } catch (err) {
    console.error('square-link-sync threw', err);
    return null;
  }
}

/** Did the sync change the list, so a screen should re-read it? */
export const syncChangedList = (r: SquareLinkSyncResult | null) => !!r && r.imported + r.removed > 0;

/** One line for staff about tickets the database would not take. Null when none. */
export function refusalMessage(r: SquareLinkSyncResult | null): string | null {
  if (!r?.refused?.length) return null;
  const n = r.refused.reduce((s, x) => s + x.tickets, 0);
  const why = r.refused[0].reason;
  return `${n} ticket${n === 1 ? '' : 's'} sold in Square could not be added to the list: ${why}`;
}
