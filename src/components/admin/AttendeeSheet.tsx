/**
 * AttendeeSheet
 *
 * Staff-only drawer listing who is attending a showing (or every showing of a
 * production). Opened by clicking the `sold / capacity` badge in the admin
 * Listings panel, so staff can go from "12 sold" to "which twelve" without
 * leaving the dashboard, and by the Ticket holders button on the POS Presales
 * panel.
 *
 * The UI says **ticket holders**, not "attendees" — someone who has bought a
 * seat has not necessarily turned up, and the Checked In column is the thing
 * that says whether they did. The component and the `showing_attendees` RPC
 * keep their original names, so search for either.
 *
 * Contact details come from the `showing_attendees` RPC, not from embedding
 * `profiles` in the tickets select. RLS on `profiles` restricts every row to its
 * own owner or an admin, and PostgREST applies RLS to embedded resources too —
 * so for a staff-only account the embed silently returned NULL and this drawer
 * listed a roster of "Unknown" with no email or phone. The RPC returns three
 * contact columns for tickets the caller is entitled to see, and deliberately
 * not the marketing or Mailchimp lifetime-value columns that also live on that
 * table. `exportContactsCsv` walks the same RPC.
 *
 * How a seat was paid for is the third fetch, for a related reason. A ticket
 * records `payment_method`, but *which film pass* bought it is not a column on
 * tickets and deliberately is not one: `film_pass_redemptions` already ties a
 * pass to the ticket it minted, and copying that onto the ticket would be a
 * second place for the same fact to live and a second place for it to be
 * wrong. So the pass is read from the redemption row and merged in here by
 * ticket id, exactly as contacts are.
 */

import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, Printer } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { formatShowtime } from '@/lib/datetime';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { refusalMessage, syncChangedList, syncSquareLinkSales } from '@/lib/squareLinkSync';
import { groupParties, WillCallSheet, type WillCallParty } from '@/components/admin/WillCallSheet';
import { checkInFromList, undoCheckInFromList } from '@/lib/listCheckIn';
import { hasTypes, isTierSoldOut, typeLabel, type TypeCount } from '@/lib/ticketTypeCounts';
import { admissionsByItem, normaliseAdmissionCount } from '@/lib/doorAdmissions';

interface AttendeeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Heading shown in the drawer — the movie/event title, plus showtime when scoped to one showing. */
  title: string;
  /** Showings whose tickets to list. One id for a single showing, many for a whole production. */
  showingIds: string[];
  /** Total seats across those showings, for the count-to-capacity header. */
  capacity: number;
}

interface AttendeeRow {
  id: string;
  status: string;
  purchased_at: string;
  /** Null until the QR is scanned at the door. The whole point of the column. */
  scanned_at: string | null;
  total_price: number | null;
  payment_method: string | null;
  comp_recipient_name: string | null;
  comp_recipient_email: string | null;
  /** Merged in from `showing_attendees`; not an embedded relation. */
  contact: { display_name: string | null; email: string | null; phone: string | null } | null;
  /** The sticker that bought this seat, merged in from `film_pass_redemptions`. */
  passCode: string | null;
  seats: { seat_row: string | null; seat_number: number | null; section: string | null } | null;
  showings: { start_time: string } | null;
  /**
   * The ticket type (price tier) it was sold as. Null for a ticket with no
   * tier, such as one bought before the showing had tiers.
   */
  showing_price_tiers: { tier_name: string; display_order: number; max_tickets: number | null } | null;
}

/**
 * How many of these rows are each ticket type, by name.
 *
 * `withLimits` carries each tier's ticket limit, which only means something
 * for one showing: a list covering several showings adds their tickets
 * together, and two showings' limits of 50 are not a limit of 100.
 */
export function countByType(
  rows: Pick<AttendeeRow, 'showing_price_tiers'>[],
  withLimits = false,
): TypeCount[] {
  const byName = new Map<string | null, TypeCount>();
  for (const r of rows) {
    const t = r.showing_price_tiers;
    const name = t?.tier_name ?? null;
    const prev = byName.get(name);
    if (prev) prev.sold += 1;
    else byName.set(name, {
      name,
      order: t?.display_order ?? 0,
      sold: 1,
      max: withLimits ? t?.max_tickets ?? null : null,
    });
  }
  return [...byName.values()].sort((a, b) => {
    if (a.name === null) return 1;
    if (b.name === null) return -1;
    return a.order - b.order || a.name.localeCompare(b.name);
  });
}

const seatLabel = (s: AttendeeRow['seats']) => {
  if (!s) return '—';
  const parts = [s.section, s.seat_row, s.seat_number].filter(v => v !== null && v !== undefined && v !== '');
  return parts.length ? parts.join('-') : '—';
};

/**
 * How the seat was paid for, in the words the box office uses.
 *
 * Unmapped values fall through to a de-underscored version of whatever is on
 * the row rather than to a placeholder: a payment method this list has not
 * caught up with is still more useful shown than hidden, and showing it is what
 * makes the omission visible.
 */
const PURCHASE_TYPES: Record<string, string> = {
  card: 'Card',
  cash: 'Cash',
  online: 'Online',
  comp: 'Comp',
  free: 'Free',
  film_pass: 'Film pass',
  // Sold through a Square payment link and brought onto this list by
  // square-link-sync (BRIEF-rental-will-call). No QR: the door finds them by
  // name and checks them in from this list.
  square_link: 'Payment link',
  // Sold in Square itself and imported the same way (BRIEF-square-sales-import):
  // Square Online, and the Square register at the box office, where a walk-up
  // usually leaves no name.
  square_online: 'Square Online',
  square_pos: 'Square register',
  // Billed on a Square invoice (a rental or event's invoice), and any Square
  // source the sync does not know by name. Never "register": that would say a
  // stranger walked up to the counter.
  square_invoice: 'Square invoice',
  square_other: 'Square (other)',
};

const purchaseType = (method: string | null) =>
  method ? (PURCHASE_TYPES[method] ?? method.replace(/_/g, ' ')) : '—';

/**
 * Which pass, short enough to read off a screen.
 *
 * A sticker's identity is its `qr_code`, minted as `PASS:<uuid>` — unguessable
 * by design and unreadable as a consequence. The tail is what staff can
 * actually compare against the paper in front of them, and it is only ever used
 * to tell two passes apart in one list, never to look one up: the box office
 * searches by scanning the code or by the patron, both of which take the whole
 * thing.
 */
const passLabel = (qrCode: string | null) =>
  qrCode ? `…${qrCode.slice(-6).toUpperCase()}` : null;

// Comp tickets are issued to a recipient who may not be the account holder, so
// fall back to the comp fields before giving up on a name.
const attendeeName = (r: AttendeeRow) =>
  r.contact?.display_name || r.comp_recipient_name || 'Unknown';
const attendeeEmail = (r: AttendeeRow) => r.contact?.email || r.comp_recipient_email || '';

export function AttendeeSheet({ open, onOpenChange, title, showingIds, capacity }: AttendeeSheetProps) {
  const [rows, setRows] = useState<AttendeeRow[]>([]);
  const [loading, setLoading] = useState(false);
  // Bumped when square-link-sync changed the list, so the rows are read again.
  const [version, setVersion] = useState(0);
  const [printing, setPrinting] = useState<WillCallParty[] | null>(null);
  // Tickets with a check-in (or undo) on its way, so a second tap waits.
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const setScanned = (id: string, scannedAt: string | null) =>
    setRows(prev => prev.map(r => (r.id === id ? { ...r, scanned_at: scannedAt } : r)));
  const markBusy = (id: string, on: boolean) =>
    setBusyIds(prev => {
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });

  // Checking in from the list, by tapping the name or "Check in". This is how a
  // Square payment-link buyer gets in at all: they have no QR to scan.
  const checkIn = async (r: AttendeeRow) => {
    if (busyIds.has(r.id)) return;
    markBusy(r.id, true);
    const out = await checkInFromList(r.id);
    markBusy(r.id, false);
    if (out.checkedIn) setScanned(r.id, out.scannedAt ?? new Date().toISOString());
    if (out.problem && !out.checkedIn) { toast.error(out.problem); return; }
    toast.success(out.problem ? `${attendeeName(r)}: ${out.problem}` : `Checked in ${attendeeName(r)}`, {
      action: { label: 'Undo', onClick: () => { void undo(r); } },
    });
  };

  // A tap on a list can land on the wrong row, which a scan cannot; so every
  // check-in can be taken back, from its toast or by tapping the time.
  const undo = async (r: AttendeeRow) => {
    if (busyIds.has(r.id)) return;
    markBusy(r.id, true);
    const out = await undoCheckInFromList(r.id);
    markBusy(r.id, false);
    if (out.problem) { toast.error(out.problem); return; }
    setScanned(r.id, null);
    toast(`${attendeeName(r)} is no longer checked in`, {
      action: { label: 'Check in', onClick: () => { void checkIn(r); } },
    });
  };

  const key = showingIds.join(',');

  // Payment-link buyers exist only in Square until this runs. It goes in
  // parallel with the read below rather than in front of it: the first import
  // for a big show makes a few Square calls per order, and the drawer should
  // show what is already known meanwhile, then refresh if the sync added any.
  useEffect(() => {
    if (!open || showingIds.length === 0) return;
    let cancelled = false;
    syncSquareLinkSales(showingIds).then((r) => {
      if (cancelled) return;
      if (r === null) toast.warning('Could not check Square for sales made there; this list may be missing some');
      const refused = refusalMessage(r);
      if (refused) toast.warning(refused);
      if (syncChangedList(r)) setVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key]);

  useEffect(() => {
    if (!open || showingIds.length === 0) {
      setRows([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    // Three calls, in parallel: the ticket rows, the contact details for them,
    // and the pass that bought each film-pass seat. They are separate because
    // neither of the last two can come from a join — see the note at the top of
    // this file.
    Promise.all([
      supabase
        .from('tickets')
        .select(
          'id, status, purchased_at, scanned_at, total_price, payment_method, comp_recipient_name, comp_recipient_email, ' +
            'seats(seat_row, seat_number, section), showings(start_time), ' +
            // Staff read every tier, inactive ones included (the tiers' SELECT
            // policy), so a type retired after the sale still has its name.
            'showing_price_tiers(tier_name, display_order, max_tickets)'
        )
        .in('showing_id', showingIds)
        // Confirmed only. A pending row is a checkout still in flight and a
        // failed one a declined card; neither holds a seat, and a refunded
        // one gave its seat back. Without this the drawer listed every attempt
        // — four declines from one buyer sat beside the two tickets that went
        // through — the header counted them all as "seats sold" (9 against a
        // badge that said 5), and the CSV exported them as ticket holders. The
        // badge that opens this drawer and showing_ticket_counts() both count
        // status = 'confirmed'; this is the same rule, so the two agree.
        .eq('status', 'confirmed')
        .order('purchased_at', { ascending: false }),
      supabase.rpc('showing_attendees', { p_showing_ids: showingIds }),
      // Paged, unlike the two above. A pass may now admit several people to one
      // screening, so redemptions are no longer bounded by "one per pass per
      // showing" — and PostgREST truncates at 1,000 rows without saying so,
      // which here would read as a handful of pass admissions mysteriously
      // showing no pass at all.
      fetchAllRows((from, to) =>
        supabase
          .from('film_pass_redemptions')
          .select('ticket_id, user_film_passes!film_pass_redemptions_pass_id_fkey(qr_code)')
          .in('showing_id', showingIds)
          // Ordered by the primary key, not by redeemed_at: paging needs a
          // total order, and two admissions on one pass now routinely share a
          // timestamp to the second — which is exactly when a non-unique sort
          // starts dropping and repeating rows across page boundaries.
          .order('id')
          .range(from, to)
      ),
    ])
      .then(([ticketsRes, contactsRes, passesRes]) => {
        if (cancelled) return;
        if (ticketsRes.error) {
          console.error('AttendeeSheet tickets:', ticketsRes.error);
          toast.error('Could not load ticket holders');
          setRows([]);
          setLoading(false);
          return;
        }
        // A contact lookup that fails degrades to names-only rather than an
        // empty drawer: the seats and totals are still worth showing.
        if (contactsRes.error) {
          console.error('AttendeeSheet contacts:', contactsRes.error);
          toast.error('Could not load ticket holder contact details');
        }
        // A pass lookup that fails degrades further still, and silently: the
        // Purchase Type column already says "Film pass" from the ticket itself,
        // so all that is lost is which one. Not worth a second red toast over
        // the contacts one.
        if (passesRes.error) {
          console.error('AttendeeSheet pass redemptions:', passesRes.error);
        }
        const byTicket = new Map<string, AttendeeRow['contact']>(
          ((contactsRes.data ?? []) as any[]).map(c => [
            c.ticket_id as string,
            { display_name: c.display_name, email: c.email, phone: c.phone },
          ])
        );
        const passByTicket = new Map<string, string | null>(
          (passesRes.data ?? [])
            .filter(r => r.ticket_id)
            .map(r => [r.ticket_id, r.user_film_passes?.qr_code ?? null])
        );
        setRows(
          ((ticketsRes.data ?? []) as any[]).map(
            t =>
              ({
                ...t,
                contact: byTicket.get(t.id) ?? null,
                passCode: passByTicket.get(t.id) ?? null,
              }) as AttendeeRow
          )
        );
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Keyed on the joined id string, not the array: callers build showingIds
    // inline, so a new array identity arrives on every parent render and
    // depending on it directly would refetch in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, version]);

  // Pass holders let in at the door on the Square register ("… Redeemed",
  // BRIEF-square-sales-mirror piece 3). People, not tickets: they hold no seat
  // row, so they are shown beside the seat count, never added to it. Read on
  // its own so a failure leaves the ticket list untouched; it then says
  // nothing rather than "0 admitted", which would be a claim.
  const [door, setDoor] = useState<ReturnType<typeof admissionsByItem> | null>(null);
  useEffect(() => {
    if (!open || showingIds.length === 0) {
      setDoor(null);
      return;
    }
    let cancelled = false;
    supabase.rpc('square_door_admissions', { p_showing_ids: showingIds }).then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        console.error('AttendeeSheet door admissions:', error);
        setDoor(null);
        return;
      }
      setDoor(admissionsByItem(((data ?? []) as Record<string, unknown>[]).map(normaliseAdmissionCount)));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key]);

  const multiShowing = showingIds.length > 1;
  // The Ticket type column and counts appear once any ticket here has a type;
  // a single-price show would only repeat "No type" down the list.
  const byType = countByType(rows, !multiShowing);
  const typed = hasTypes(byType);

  const exportCsv = () => {
    const header = [
      'Name', 'Email', 'Phone', 'Ticket Type', 'Seat', 'Showing', 'Purchased',
      'Checked In', 'Status', 'Purchase Type', 'Pass', 'Paid',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = rows.map(r =>
      [
        attendeeName(r),
        attendeeEmail(r),
        r.contact?.phone ?? '',
        r.showing_price_tiers?.tier_name ?? '',
        seatLabel(r.seats),
        r.showings?.start_time ? formatShowtime(r.showings.start_time, 'yyyy-MM-dd HH:mm') : '',
        r.purchased_at ? format(new Date(r.purchased_at), 'yyyy-MM-dd HH:mm') : '',
        r.scanned_at ? formatShowtime(r.scanned_at, 'yyyy-MM-dd HH:mm') : '',
        r.status,
        purchaseType(r.payment_method),
        // The whole code in an export, not the six-character tail. A
        // spreadsheet is where someone reconciles against the pass records,
        // and the tail is an abbreviation for reading, not an identifier.
        r.passCode ?? '',
        r.total_price ?? '',
      ]
        .map(esc)
        .join(',')
    );
    const blob = new Blob([[header.map(esc).join(','), ...body].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-zA-Z0-9]/g, '_')}_ticket_holders.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // The drawer is a modal, and a modal makes everything outside it inert, so
  // the print sheet only opens once the drawer has closed. See WillCallSheet.
  const printList = () => {
    setPrinting(
      groupParties(rows, (r) => ({
        name: attendeeName(r),
        email: attendeeEmail(r),
        showingStart: r.showings?.start_time ?? null,
        purchaseType: purchaseType(r.payment_method),
        checkedIn: !!r.scanned_at,
      })),
    );
    onOpenChange(false);
  };

  return (
    <>
    {printing && <WillCallSheet title={title} parties={printing} onDone={() => setPrinting(null)} />}
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader className="space-y-2">
          <SheetTitle className="font-display text-xl pr-8">{title}</SheetTitle>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="secondary">
              {rows.length} of {capacity} seats sold
            </Badge>
            {multiShowing && (
              <Badge variant="outline">across {showingIds.length} showings</Badge>
            )}
            {rows.length > 0 && (
              <Badge variant="outline">{rows.filter(r => r.scanned_at).length} checked in</Badge>
            )}
            {door && door.total > 0 && (
              <Badge variant="outline">+ {door.total} on a pass at the door</Badge>
            )}
            {typed && byType.map(c => (
              <Badge
                key={c.name ?? '(none)'}
                variant={isTierSoldOut(c) ? 'default' : 'outline'}
              >
                {typeLabel(c.name)}: {c.sold}
                {c.max !== null && ` of ${c.max}`}
                {isTierSoldOut(c) && ' · Sold out'}
              </Badge>
            ))}
            {rows.length > 0 && (
              <Button variant="outline" size="sm" className="h-7" onClick={exportCsv}>
                <Download className="h-3.5 w-3.5 mr-1" /> Export CSV
              </Button>
            )}
            {rows.length > 0 && (
              <Button variant="outline" size="sm" className="h-7" onClick={printList}>
                <Printer className="h-3.5 w-3.5 mr-1" /> Print list
              </Button>
            )}
          </div>
          {door && door.total > 0 && (
            <p className="text-sm text-muted-foreground">
              Let in on a pass at the door (Square register, not seats sold):{' '}
              {door.items.map(i => `${i.name} ${i.admitted}`).join(' · ')}
            </p>
          )}
        </SheetHeader>

        <div className="mt-6">
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Loading ticket holders…</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No tickets sold yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ticket holder</TableHead>
                  <TableHead>Contact</TableHead>
                  {typed && <TableHead>Ticket type</TableHead>}
                  <TableHead>Seat</TableHead>
                  {multiShowing && <TableHead>Showing</TableHead>}
                  <TableHead>Purchased</TableHead>
                  <TableHead>Checked In</TableHead>
                  <TableHead>Purchase Type</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">
                      {/* Tap the name to check them in. Once in, the name is
                          plain text, so a second tap cannot undo it by
                          accident; undo is the time badge or the toast. */}
                      {r.scanned_at ? (
                        attendeeName(r)
                      ) : (
                        <button
                          type="button"
                          className="text-left underline decoration-dotted underline-offset-4 hover:decoration-solid disabled:opacity-60"
                          disabled={busyIds.has(r.id)}
                          onClick={() => checkIn(r)}
                          aria-label={`Check in ${attendeeName(r)}`}
                        >
                          {attendeeName(r)}
                        </button>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <div>{attendeeEmail(r) || '—'}</div>
                      {r.contact?.phone && <div>{r.contact.phone}</div>}
                    </TableCell>
                    {typed && (
                      <TableCell className="text-sm">
                        {typeLabel(r.showing_price_tiers?.tier_name ?? null)}
                      </TableCell>
                    )}
                    <TableCell className="text-sm">{seatLabel(r.seats)}</TableCell>
                    {multiShowing && (
                      <TableCell className="text-xs whitespace-nowrap">
                        {r.showings?.start_time
                          ? formatShowtime(r.showings.start_time, 'MMM d, yyyy h:mm a')
                          : '—'}
                      </TableCell>
                    )}
                    <TableCell className="text-xs whitespace-nowrap">
                      {r.purchased_at ? format(new Date(r.purchased_at), 'MMM d, yyyy h:mm a') : '—'}
                    </TableCell>
                    {/* The door's own answer to "has this person come in yet".
                        Rendered in the venue's zone, not the viewer's: a staff
                        laptop set to Mountain would otherwise report every
                        admission an hour late, and late shows on the wrong day. */}
                    <TableCell className="whitespace-nowrap">
                      {r.scanned_at ? (
                        <button
                          type="button"
                          disabled={busyIds.has(r.id)}
                          onClick={() => undo(r)}
                          title="Undo this check-in"
                          aria-label={`Checked in at ${formatShowtime(r.scanned_at, 'h:mm a')}. Undo check-in for ${attendeeName(r)}`}
                        >
                          <Badge variant="default" className="text-xs">
                            {formatShowtime(r.scanned_at, 'h:mm a')}
                          </Badge>
                        </button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={busyIds.has(r.id)}
                          onClick={() => checkIn(r)}
                          aria-label={`Check in ${attendeeName(r)}`}
                        >
                          {busyIds.has(r.id) ? 'Checking in…' : 'Check in'}
                        </Button>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="text-sm">{purchaseType(r.payment_method)}</span>
                      {/* Which sticker, for pass admissions only. A pass may
                          admit several people to one screening now, so this is
                          what tells four separate seats apart as one party on
                          one pass rather than four unrelated pass holders. */}
                      {r.payment_method === 'film_pass' && (
                        <div className="text-xs text-muted-foreground font-mono">
                          {passLabel(r.passCode) ?? 'pass not recorded'}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {/* The values this table actually holds are confirmed,
                          pending, failed and refunded. This compared against
                          `valid` and `active`, which it never has, so every row
                          rendered muted. Only confirmed rows reach the drawer
                          now, so the lit variant is the one that shows; the
                          test is kept honest rather than dropped so the column
                          stays right if the filter above ever widens. */}
                      <Badge
                        variant={r.status === 'confirmed' ? 'default' : 'secondary'}
                        className="text-xs capitalize"
                      >
                        {r.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </SheetContent>
    </Sheet>
    </>
  );
}
