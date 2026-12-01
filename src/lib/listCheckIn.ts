import { supabase } from '@/integrations/supabase/client';

/**
 * Check a ticket holder in from the ticket holders list, by ticket id.
 *
 * The scanner finds a ticket by its QR code. A Square payment-link buyer has no
 * QR code (square-link-sync imports none, and they only ever had Square's
 * receipt), so the list is the only way to mark them in. Any ticket can be
 * checked in this way, though. Staff only; the database refuses anyone else.
 * See migration 20261201070650_check_in_ticket_by_id.sql.
 */

export interface CheckInOutcome {
  /** The ticket is now checked in (true) or not (false), as the database says. */
  checkedIn: boolean;
  scannedAt: string | null;
  /** Null when the action did what was asked. */
  problem: string | null;
}

const UNREACHABLE = "Couldn't reach the server. Nothing was changed; try again.";
const FORBIDDEN = 'Your account cannot check tickets in.';

export async function checkInFromList(ticketId: string): Promise<CheckInOutcome> {
  const { data, error } = await supabase.rpc('check_in_ticket_by_id', { p_ticket_id: ticketId });
  if (error) return { checkedIn: false, scannedAt: null, problem: UNREACHABLE };
  const r = (data ?? {}) as { verdict?: string; scanned_at?: string | null };
  switch (r.verdict) {
    case 'valid':
      return { checkedIn: true, scannedAt: r.scanned_at ?? null, problem: null };
    case 'already_scanned':
      // Someone else got there first (another device, or the scanner). The
      // ticket is in either way; say so rather than calling it an error.
      return { checkedIn: true, scannedAt: r.scanned_at ?? null, problem: 'Already checked in.' };
    case 'not_confirmed':
      return { checkedIn: false, scannedAt: null, problem: 'This ticket is not confirmed (refunded or unpaid), so it does not admit anyone.' };
    case 'not_found':
      return { checkedIn: false, scannedAt: null, problem: 'That ticket no longer exists. Reopen the list.' };
    case 'forbidden':
      return { checkedIn: false, scannedAt: null, problem: FORBIDDEN };
    default:
      return { checkedIn: false, scannedAt: null, problem: UNREACHABLE };
  }
}

export async function undoCheckInFromList(ticketId: string): Promise<CheckInOutcome> {
  const { data, error } = await supabase.rpc('undo_ticket_check_in', { p_ticket_id: ticketId });
  if (error) return { checkedIn: true, scannedAt: null, problem: UNREACHABLE };
  const r = (data ?? {}) as { verdict?: string };
  switch (r.verdict) {
    case 'undone':
    case 'not_checked_in':
      return { checkedIn: false, scannedAt: null, problem: null };
    case 'not_found':
      return { checkedIn: false, scannedAt: null, problem: 'That ticket no longer exists. Reopen the list.' };
    case 'forbidden':
      return { checkedIn: true, scannedAt: null, problem: FORBIDDEN };
    default:
      return { checkedIn: true, scannedAt: null, problem: UNREACHABLE };
  }
}
