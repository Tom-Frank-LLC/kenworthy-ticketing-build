import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Ban, Calendar, Edit, Lock, LockOpen, Trash2, Undo2, Users } from 'lucide-react';
import { formatShowtime } from '@/lib/datetime';
import { hasTypes, isTierSoldOut, typeLabel, type TypeCount } from '@/lib/ticketTypeCounts';

/**
 * `sold / capacity`, plus how many of those have been checked in, clickable to
 * open the attendee list for that showing.
 *
 * The check-in figure is only meaningful once someone has actually scanned, so
 * it stays hidden at zero rather than showing "· 0 in" against every future
 * showing on the schedule. *
 * `labelled` spells out "Ticket holders" beside the count. A bare "0 / 530"
 * pill did not read as the way into the ticket-holder list: staff looking for
 * a renter's door list could not find it (Nov 2026). The production row uses
 * the label; the per-showing rows under it keep the compact pill, with the
 * people icon to say what it opens.
 */
export function TicketCountBadge({
  sold,
  scanned,
  capacity,
  onClick,
  labelled = false,
}: {
  sold: number;
  scanned: number;
  capacity: number;
  onClick: () => void;
  labelled?: boolean;
}) {
  const soldOut = capacity > 0 && sold >= capacity;
  return (
    <button
      type="button"
      onClick={onClick}
      title={
        `${sold} of ${capacity} tickets sold${soldOut ? ' (sold out)' : ''}` +
        `${scanned > 0 ? `, ${scanned} checked in` : ''} — click to see ticket holders`
      }
      aria-label={`View ${sold} ticket holders`}
      className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Badge
        variant={soldOut ? 'default' : 'secondary'}
        className="text-xs whitespace-nowrap cursor-pointer hover:bg-secondary/70 transition-colors"
      >
        <Users className="h-3 w-3 mr-1" aria-hidden="true" />
        {labelled && 'Ticket holders · '}
        {sold} / {capacity}
        {scanned > 0 && ` · ${scanned} in`}
      </Badge>
    </button>
  );
}

/**
 * Sold tickets split by type ("General Admission 170 · Preferred Seating 46"),
 * beside the sold / capacity count. Nothing for a showing with no ticket types,
 * where the split would only repeat the total. See lib/ticketTypeCounts.ts.
 */
export function TicketTypeCounts({ counts, className }: { counts: TypeCount[]; className?: string }) {
  if (!hasTypes(counts)) return null;
  return (
    <p className={`text-xs text-muted-foreground ${className ?? ''}`}>
      <span className="sr-only">Tickets sold by type: </span>
      {counts.map((c, i) => (
        <span key={c.name ?? '(none)'} className="whitespace-nowrap">
          {i > 0 && <span aria-hidden> · </span>}
          {typeLabel(c.name)} <span className="font-medium text-foreground">{c.sold}</span>
          {c.max !== null && <> of {c.max}</>}
          {/* In words and as a badge, so a closed tier stands out on a row of
              numbers. Past the limit too: a limit set below what had already
              sold closes the tier without undoing those sales. */}
          {isTierSoldOut(c) && (
            <Badge variant="outline" className="ml-1 px-1.5 py-0 text-xs uppercase tracking-wide text-foreground">
              Sold out
            </Badge>
          )}
        </span>
      ))}
    </p>
  );
}

/**
 * The showings hanging off one production, rendered under its card.
 *
 * Extracted from the Movies listing rather than copied into Live Events. The
 * two tabs list the same thing — a title and the nights it plays — and had
 * drifted into two different screens: Movies showed its showings inline while
 * Live Events showed only an aggregate count, so the only way to date a
 * concert was to open the Movies tab and pick it out of a category selector.
 * One component means a fix to the row (a new badge, a new control) lands on
 * both listings instead of one.
 */
export function ProductionShowings({
  showings,
  productionTitle,
  heading = 'Showings',
  getSold,
  getScanned,
  getTypeCounts,
  onOpenAttendees,
  onToggleSoldOut,
  onToggleCancelled,
  onDeleteShowing,
}: {
  showings: any[];
  productionTitle: string;
  /** "Showings" under a film, "Shows" under a live event. */
  heading?: string;
  getSold: (showingId: string) => number;
  getScanned: (showingId: string) => number;
  /** Sold tickets by type for one showing; see TicketTypeCounts. */
  getTypeCounts?: (showingId: string) => TypeCount[];
  onOpenAttendees: (title: string, showingIds: string[], capacity: number) => void;
  onToggleSoldOut: (showing: any) => void;
  /** Cancel, or restore a cancelled showing. `sold` is for the confirm. */
  onToggleCancelled: (showing: any, sold: number) => void;
  onDeleteShowing: (showingId: string) => void;
}) {
  if (showings.length === 0) return null;

  return (
    <div className="mt-3 pl-8 space-y-2">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{heading}</p>
      {showings.map(showing => (
        <div key={showing.id} className="flex items-center justify-between rounded-md bg-secondary/50 px-3 py-2">
          <div className="flex gap-2 items-center flex-wrap">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-sm">
              {formatShowtime(showing.start_time, 'MMM d, yyyy h:mm a')}
            </span>
            <span className="text-sm text-muted-foreground">• ${Number(showing.ticket_price).toFixed(2)}</span>
            {showing.venues?.name && (
              <Badge variant="secondary" className="text-xs">{showing.venues.name}</Badge>
            )}
            {/* Said on the row as well as in the toggle's tooltip. A closed
                showing looks identical to an open one otherwise, and the
                difference matters most when scanning the list. */}
            {showing.manually_sold_out && !showing.cancelled_at && (
              <Badge variant="destructive" className="text-xs">Sold Out</Badge>
            )}
            {showing.cancelled_at && (
              <Badge variant="outline" className="text-xs">Cancelled</Badge>
            )}
            {getTypeCounts && <TicketTypeCounts counts={getTypeCounts(showing.id)} className="basis-full sm:basis-auto" />}
          </div>
          <div className="flex items-center gap-1">
            <TicketCountBadge
              sold={getSold(showing.id)}
              scanned={getScanned(showing.id)}
              capacity={showing.total_seats || 0}
              onClick={() =>
                onOpenAttendees(
                  `${productionTitle} — ${formatShowtime(showing.start_time, 'MMM d, yyyy h:mm a')}`,
                  [showing.id],
                  showing.total_seats || 0
                )
              }
            />
            {/* Not offered on a walk-in night: nothing is issued, so there is
                nothing to sell out. */}
            {/* A cancelled night sells nothing, so selling out means nothing. */}
            {!showing.no_ticket_required && !showing.cancelled_at && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={showing.manually_sold_out ? 'Reopen online sales' : 'Mark sold out'}
                    onClick={() => onToggleSoldOut(showing)}
                  >
                    {showing.manually_sold_out
                      ? <LockOpen className="h-3.5 w-3.5 text-success" />
                      : <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {showing.manually_sold_out
                    ? 'Reopen online sales. The showing starts selling again if seats and timing allow.'
                    : 'Mark sold out. Closes online sales only — the box office can still sell and comp.'}
                </TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={showing.cancelled_at ? 'Restore showing' : 'Cancel showing'}
                  onClick={() => onToggleCancelled(showing, getSold(showing.id))}
                >
                  {showing.cancelled_at
                    ? <Undo2 className="h-3.5 w-3.5 text-muted-foreground" />
                    : <Ban className="h-3.5 w-3.5 text-muted-foreground" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {showing.cancelled_at
                  ? 'Restore. The showing goes back on the website and on sale.'
                  : 'Cancel. Takes it off the website and the calendar and stops sales. Sold tickets are not refunded.'}
              </TooltipContent>
            </Tooltip>
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/admin/showings/${showing.id}`}><Edit className="h-3.5 w-3.5" /></Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onDeleteShowing(showing.id)}>
              <Trash2 className="h-3.5 w-3.5 text-destructive" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
