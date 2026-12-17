import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { invokeFunction } from '@/lib/functions';
import { SquareCardForm, type SquareCardFormHandle } from '@/components/SquareCardForm';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { Film, Calendar, Clock, Check, Minus, Plus, MapPin, Sparkles, Music, CreditCard, ExternalLink } from 'lucide-react';
import { SeatMap } from '@/components/SeatMap';
import { SalesFinalNote } from '@/components/SalesFinalNote';
import { GuestCheckoutForm } from '@/components/GuestCheckoutForm';
import { CheckoutError } from '@/components/CheckoutError';
import { CheckoutTurnstile } from '@/components/CheckoutTurnstile';
import { useTurnstileGate } from '@/hooks/useTurnstileGate';
import { DonationPrompt } from '@/components/DonationPrompt';
import { PromoCodeField } from '@/components/PromoCodeField';
import { type Seat, type PriceTier } from '@/lib/booking';
import { useOrderQuote } from '@/lib/quote';
import { describeOffer, fetchDiscountRules } from '@/lib/discounts';
import type { DiscountRule } from '@/lib/discounts';
import { ProductionMedia, ProductionMetaBadges, displayedRuntime } from '@/components/ProductionMedia';
import { PreviouslyScreened } from '@/components/PreviouslyScreened';
import { ArchiveBand } from '@/components/archive/ArchiveBand';
import { ArchiveRun } from '@/components/archive/ArchiveRun';
import { ArchiveTitleCard } from '@/components/archive/ArchiveTitleCard';
import { kenworthyNameOn } from '@/lib/archiveFilms';
import { SEO } from '@/components/SEO';
import { syncMailchimpProfile, subscribeToMailchimp } from '@/lib/mailchimp';
import { ticketPagePath } from '@/lib/tickets';
import { fetchShowingAvailability, tierRoomLeft, type TierAvailability } from '@/lib/availability';
import { formatShowtime } from '@/lib/datetime';
import {
  NOT_SOLD_HERE_MESSAGE,
  NO_TICKET_REQUIRED_MESSAGE,
  SHOWING_PASSED_MESSAGE,
  externalTicketLabel,
  isManuallySoldOut,
  isPast,
  needsNoTicket,
  soldOutMessage,
  ticketsSoldHere,
} from '@/lib/purchasable';
import { showingTitle } from '@/lib/showingTitle';
import { safeHttpUrl } from '@/lib/safeUrl';
import { fetchSiblingShowings } from '@/lib/showtimes';
import { ShowtimeChips } from '@/components/home/ShowtimeChips';
import type { UpcomingShowing } from '@/components/home/TrailerFeed';
import { SITE_URL } from '@/lib/site';
import { htmlToPlainText, toMetaDescription } from '@/lib/richText';
import { RichText } from '@/components/RichText';
import { ShowingUnavailable } from '@/components/ShowingUnavailable';
import { MOVIE_PUBLIC_COLUMNS } from '@/lib/movieColumns';

type ProductionType = 'movie' | 'event' | 'concert';

function getProductionMeta(type: ProductionType) {
  switch (type) {
    case 'movie': return { icon: Film, label: 'Movie' };
    case 'event': return { icon: Sparkles, label: 'Event' };
    case 'concert': return { icon: Music, label: 'Concert' };
  }
}

/**
 * Shown in place of the ticket picker once there is nothing left to pick.
 *
 * Two states share this notice, and they are not the same fact:
 *
 *   * Capacity. The seats really are gone, counted by this system. The
 *     reopening note is not a hedge — checkout writes rows as pending before
 *     charging, and an abandoned pending row stops holding its seat after
 *     ticket_hold_window(), so capacity genuinely can come back.
 *   * `manual`. An admin closed the showing by hand because the room filled
 *     somewhere we cannot see. No expiring hold will reverse that, so the
 *     reopening sentence would be a false promise and is dropped; the box
 *     office, which knows what actually happened, is the only useful next
 *     step. A custom `message` replaces the standard line entirely.
 *
 * They share the heading because they are the same fact to a patron: there is
 * no ticket for them here.
 */
function SoldOutNotice({
  assigned,
  manual = false,
  message,
}: {
  assigned: boolean;
  manual?: boolean;
  message?: string;
}) {
  return (
    <div
      role="status"
      className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-center"
    >
      <p className="font-display text-base font-semibold text-destructive">Sold Out</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {manual ? (
          <>
            {message}{' '}
            Please ask the box office about availability.
          </>
        ) : (
          <>
            {assigned
              ? 'Every seat for this showing has been taken.'
              : 'All tickets for this showing have been sold.'}{' '}
            Seats occasionally reopen when an unfinished checkout expires, so it is worth checking
            back — or ask the box office about availability.
          </>
        )}
      </p>
    </div>
  );
}

/**
 * Shown in place of the entire buy flow once the showing is over.
 *
 * Replaces the ticket picker, the seat map and the order summary rather than
 * disabling them — you cannot buy a ticket to something that has already
 * happened, and a greyed-out button invites the reader to work out why. The
 * page above it stays: title, poster, showtime, cast. Past programming is
 * worth keeping readable at a theatre with a hundred years of it.
 *
 * The rule is src/lib/purchasable.ts. The server refuses the sale
 * independently — see supabase/functions/_shared/pricing.ts — so this is
 * presentation, not enforcement.
 */
function PassedNotice({ startTime }: { startTime: string }) {
  return (
    <div
      role="status"
      className="rounded-lg border border-border bg-secondary/40 p-6 text-center"
    >
      <p className="font-display text-lg font-semibold">This showing has passed.</p>
      <p className="mt-1 text-sm text-muted-foreground">
        It played on {formatShowtime(startTime, "EEEE, MMMM d, yyyy 'at' h:mm a")}. Tickets are no
        longer available.
      </p>
      {/* Two ways forward rather than one. A reader who followed a link to a
          film that has already played is looking for either what is on
          tonight or a date that suits them; the run's own remaining dates,
          when there are any, sit directly beneath this notice. */}
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        <Button variant="outline" asChild>
          <Link to="/">See what&rsquo;s playing now</Link>
        </Button>
        <Button variant="ghost" asChild>
          <Link to="/calendar">Browse the calendar</Link>
        </Button>
      </div>
    </div>
  );
}

/**
 * A showing from the screened-films archive (`showings.is_archival`).
 *
 * In place of PassedNotice, because two of its sentences are wrong here: the
 * archive records the date a film played, not the time — the 7:00 PM on the
 * row is a placeholder — and "tickets are no longer available" describes a
 * sale this showing never had.
 */
function ArchivalNotice({ startTime }: { startTime: string }) {
  // The archive's aged-paper panel (--archive-* tokens, contrast computed in
  // src/index.css). The links are styled here rather than as <Button>s: the
  // outline button paints the page's dark background, which sits on the paper
  // as a hole.
  const link =
    'inline-flex items-center rounded-md border border-archive-rule px-4 py-2 text-sm font-medium text-archive-ink hover:bg-archive-rule hover:text-archive-paper transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-archive-rule focus-visible:ring-offset-2 focus-visible:ring-offset-archive-paper';
  return (
    <div role="status" className="rounded-lg bg-archive-paper p-1.5 text-archive-ink">
      <div className="rounded-md border-4 border-double border-archive-rule px-6 py-6 text-center">
        <p className="font-display text-sm uppercase tracking-[0.25em] text-archive-rule">Played here</p>
        <p className="mt-1 font-display text-2xl">
          {formatShowtime(startTime, 'EEEE, MMMM d, yyyy')}
        </p>
        <p className="mt-2 text-sm text-archive-ink-muted">
          From the Kenworthy&rsquo;s screening archive, drawn from a century of newspaper listings
          and theater records.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Link to="/history" className={link}>Explore a century of films</Link>
          <Link to="/" className={link}>See what&rsquo;s playing now</Link>
        </div>
      </div>
    </div>
  );
}

/**
 * A showing staff cancelled.
 *
 * Listed nowhere (cancelling also makes it inactive, which every listing
 * filters on), so a reader only lands here from a direct link, most likely the
 * one in their ticket email. "Not found" would be the wrong answer to them;
 * this says what happened. Refunds are handled by the box office, so the page
 * does not promise one. See docs/briefs/BRIEF-showing-cancellation.md.
 */
function CancelledNotice({ startTime }: { startTime: string }) {
  return (
    <div
      role="status"
      className="rounded-lg border border-border bg-secondary/40 p-6 text-center"
    >
      <p className="font-display text-lg font-semibold">This showing was cancelled.</p>
      <p className="mt-1 text-sm text-muted-foreground">
        It was scheduled for {formatShowtime(startTime, "EEEE, MMMM d, yyyy 'at' h:mm a")}. If you
        bought tickets, contact the box office.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        <Button variant="outline" asChild>
          <Link to="/">See what&rsquo;s playing now</Link>
        </Button>
        <Button variant="ghost" asChild>
          <Link to="/calendar">Browse the calendar</Link>
        </Button>
      </div>
    </div>
  );
}

/**
 * A showing whose tickets are not sold here.
 *
 * Two facts share this panel because they share a consequence — nothing to
 * buy on this page — and differ only in where to point. An RSVP production
 * (a film sold through a festival's own box office, an event booked on
 * somebody else's form) gets the outside link, opened in a new tab so this
 * page, with the date and the venue on it, is still there when they come
 * back. An info-only one gets the sentence and nothing else: there is no
 * ticket anywhere, and a button would promise one.
 *
 * Presentation, not enforcement. price_ticket_order refuses the sale for a
 * stale tab or a direct call — the same sentence, so the two agree.
 */
function ExternalTicketingPanel({
  production,
  productionType,
}: {
  production: { ticket_type?: string | null; rsvp_url?: string | null };
  productionType: ProductionType;
}) {
  const external = production.ticket_type === 'rsvp' && !!production.rsvp_url;
  return (
    <div
      role="status"
      className="rounded-lg border border-border bg-secondary/40 p-6 text-center"
    >
      <p className="font-display text-lg font-semibold">{NOT_SOLD_HERE_MESSAGE}</p>
      {external ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            Tickets for this {productionType === 'movie' ? 'screening' : 'event'} are sold through an outside site.
          </p>
          <div className="mt-4">
            <Button size="lg" asChild>
              <a href={safeHttpUrl(production.rsvp_url) ?? undefined} target="_blank" rel="noopener noreferrer">
                {externalTicketLabel(productionType)} <ExternalLink className="h-4 w-4 ml-1" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Button>
          </div>
        </>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">
          This {productionType === 'movie' ? 'screening' : 'event'} is listed for information only.
        </p>
      )}
    </div>
  );
}

/**
 * A free showing that issues no ticket — doors open, walk in.
 *
 * Keeps the two-column shape of the buy flow rather than replacing it with a
 * notice (Tom, 2026-08-27). The quantity stepper is gone because there is no
 * number to pick, no seat to hold and no capacity to count down; the order
 * summary is open from the start because there is nothing to add to it, so
 * "add tickets to continue" would be an instruction with nothing to follow.
 * It states the one fact it has, which is Free.
 *
 * The donation here is a real payment rather than a link away, and it cannot
 * reuse the mechanism the paid page uses. There, DonationPrompt is a cart
 * add-on: it sets an amount that rides on the ticket charge, and the server
 * bundles it into the same Square payment. There is no charge on this page for
 * it to ride on, so choosing an amount opens the standalone path /donate uses
 * (`square-donation`) — which needs a name, an email for the receipt, and its
 * own card. Those fields stay hidden until somebody actually chooses to give,
 * so a visitor who only wants the showtime is never asked for anything.
 */
function FreeAdmissionPanel({
  startTime,
  venueName,
  donationCents,
  onDonationChange,
  defaultEmail,
}: {
  startTime: string;
  venueName?: string | null;
  donationCents: number;
  onDonationChange: (cents: number) => void;
  defaultEmail?: string | null;
}) {
  const cardRef = useRef<SquareCardFormHandle>(null);
  const [cardReady, setCardReady] = useState(false);
  const [donorName, setDonorName] = useState('');
  const [donorEmail, setDonorEmail] = useState(defaultEmail ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [thankedCents, setThankedCents] = useState<number | null>(null);
  const turnstile = useTurnstileGate();

  const giving = donationCents > 0;
  const amount = (donationCents / 100).toFixed(2);

  const handleDonate = async () => {
    if (!donorName.trim() || !donorEmail.trim()) {
      toast.error('Your name and email are required for the receipt.');
      return;
    }
    if (!cardRef.current) {
      toast.error('Card form is not ready yet — give it a moment.');
      return;
    }
    if (turnstile.waiting) return;

    setSubmitting(true);
    // Set once a request has actually gone out — only then is the bot-check
    // token spent and in need of replacing.
    let sent = false;
    try {
      let token: string;
      try {
        token = await cardRef.current.tokenize();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Please check your card details.');
        return;
      }

      sent = true;
      const data = await invokeFunction<{ success: boolean; receiptUrl: string | null }>(
        'square-donation',
        {
          action: 'create_payment',
          sourceId: token,
          amountCents: donationCents,
          donorName: donorName.trim(),
          donorEmail: donorEmail.trim(),
          donorPhone: null,
          dedicationType: null,
          dedicateTo: null,
          notifyName: null,
          notifyEmail: null,
          message: null,
          turnstile_token: turnstile.token,
        },
      );

      if (!data?.success) {
        toast.error('Donation could not be processed.');
        return;
      }

      setThankedCents(donationCents);
      onDonationChange(0);
      toast.success(`Thank you for your $${amount} gift!`);
    } catch (err) {
      console.error('Donation submit error:', err);
      toast.error(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSubmitting(false);
      // Success or failure, the token went with the request and is spent. A
      // second gift from this panel, or a retry after a decline, needs a new one.
      if (sent) turnstile.refresh();
    }
  };

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6 min-w-0">
        <Card className="glass">
          <CardHeader>
            <CardTitle as="h2" className="font-display text-lg">Admission</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="font-display text-2xl text-success">Free — no ticket needed</p>
            <p className="text-sm text-muted-foreground">
              Admission is free and open to everyone. There is nothing to buy or reserve —
              just come to the theatre and find a seat. Seating is first-come,
              first-served.
            </p>
            <div className="flex flex-col gap-1.5 text-sm border-t border-border pt-4">
              <span className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-accent" />
                {formatShowtime(startTime, "EEEE, MMMM d, yyyy 'at' h:mm a")}
              </span>
              <span className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-accent" />
                {venueName || 'Kenworthy Performing Arts Centre'} · 508 S Main St, Moscow, ID
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/*
        Not an order summary. Nothing is being ordered, and calling it one made
        the page say "free" five times over: the header line, the Admission
        heading, an Admission row, a Total row, and a button-shaped block
        reading "Free - just show up". Four of those answered a question the
        first had already settled, and the repetition read as insistence rather
        than as welcome.

        What this card is actually for on these nights is the ask. A free
        screening is the one with no other revenue, and the copy at the bottom
        of it says exactly that. So it keeps the donation prompt and loses the
        accounting for a transaction that is not happening.
      */}
      <div id="order-summary" className="scroll-mt-24">
        <Card className="glass lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle as="h2" className="font-display text-lg">
              {giving ? 'Your gift' : 'Support the Kenworthy'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/*
              Only once there is a number worth showing. "Admission: Free" and
              "Total: Free" summarise nothing; a donation total is a figure
              somebody is about to be charged, and they should see it first.
            */}
            {giving && (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Admission</span>
                  <span className="text-success font-medium">Free</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Donation (not taxed)</span>
                  <span>${amount}</span>
                </div>
                <div className="border-t border-border pt-3">
                  <div className="flex justify-between font-bold text-base">
                    <span>Total</span>
                    <span className="text-primary">${amount}</span>
                  </div>
                </div>
              </div>
            )}

            {thankedCents !== null && !giving && (
              <p className="rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm">
                Thank you for your ${(thankedCents / 100).toFixed(2)} gift — a receipt is on
                its way.
              </p>
            )}

            <DonationPrompt
              valueCents={donationCents}
              onChange={onDonationChange}
              disabled={submitting}
            />

            {giving ? (
              <>
                {/* Only once somebody has chosen to give. A walk-in visitor who
                    just wants the showtime is never asked for a name, an email
                    or a card. */}
                <div className="border-t border-border pt-3 space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="free-donor-name">Your name</Label>
                    <Input
                      id="free-donor-name"
                      value={donorName}
                      onChange={(e) => setDonorName(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="free-donor-email">Email (for receipt)</Label>
                    <Input
                      id="free-donor-email"
                      type="email"
                      value={donorEmail}
                      onChange={(e) => setDonorEmail(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-3 flex items-center gap-1">
                      <CreditCard className="h-4 w-4" /> Payment
                    </p>
                    <SquareCardForm
                      ref={cardRef}
                      source="square-donation"
                      onReadyChange={setCardReady}
                    />
                  </div>
                </div>
                <CheckoutTurnstile gate={turnstile} />
                <Button
                  className="w-full"
                  size="lg"
                  onClick={handleDonate}
                  disabled={submitting || !cardReady || turnstile.waiting}
                >
                  <Check className="h-4 w-4 mr-1" />
                  {submitting
                    ? 'Processing...'
                    : turnstile.waitLabel ?? `Donate $${amount}`}
                </Button>
                <p className="text-sm text-muted-foreground text-center">
                  Payments are processed securely by Square. Your card details never reach
                  our servers.
                </p>
              </>
            ) : (
              <>
                {/* No button and no banner. There is no action to withhold,
                    and a button-shaped block saying "Free - just show up" was
                    the fifth time this page said the same word - after a
                    heading two feet to the left that says it at 24px. Answering
                    once, clearly, and then talking about something else reads
                    as welcome; answering five times reads as insistence. */}
                <p className="text-sm text-muted-foreground text-center">
                  Nights like this one are paid for by people who give. Add a gift above, or{' '}
                  <Link
                    to="/donate"
                    className="text-primary underline underline-offset-4 hover:no-underline"
                  >
                    give another way
                  </Link>
                  .
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function Showing() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [showing, setShowing] = useState<any>(null);
  const [production, setProduction] = useState<any>(null);
  const [productionType, setProductionType] = useState<ProductionType>('movie');
  // The poster URL that failed to load, if one did: the page then lays out as
  // if there were no poster (title card on an archive page).
  const [brokenPoster, setBrokenPoster] = useState<string | null>(null);
  const [venue, setVenue] = useState<any>(null);
  // The rest of this production's run. Empty until the showing loads, because
  // the showing is what names the production.
  const [siblingShowings, setSiblingShowings] = useState<UpcomingShowing[]>([]);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [takenSeatIds, setTakenSeatIds] = useState<Set<string>>(new Set());
  const [selectedSeats, setSelectedSeats] = useState<Set<string>>(new Set());
  const [gaQuantity, setGaQuantity] = useState(0);
  const [ticketsSold, setTicketsSold] = useState(0);
  // Each tier's own ticket limit and what is left of it (general admission).
  // Empty until availability loads, which reads as "no tier has a limit" —
  // the server refuses an over-limit order either way.
  const [tierAvailability, setTierAvailability] = useState<Map<string, TierAvailability>>(new Map());
  const [loading, setLoading] = useState(true);
  // The showing, or the title it belongs to, could not be read: a deleted or
  // mistyped id, or a production the theatre has taken down. Rendered as a
  // page of its own (ShowingUnavailable) rather than a redirect — see the
  // comment on that component. A showing that has merely *passed* is not
  // this: it loads, and renders in its passed state.
  const [unavailable, setUnavailable] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  // The last checkout failure, shown persistently by the pay button until the
  // next attempt (BRIEF-checkout-error-visibility). The server charge/pricing
  // refusals used to surface only as a Sonner toast that vanished before a
  // buyer could read it — the reason "it didn't go through" emails arrive with
  // no charge on file.
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  // Whether any of the order summary — the contact fields, card form and Pay
  // button — is on screen. The mobile order bar hides while it is. Its one job
  // is to get the buyer down to the summary; left up once they were there, its
  // "Continue" sat directly under the Pay button, looked like the way to
  // finish, and sent them back to the top of the summary instead. Buyers went
  // round that loop and left thinking they had paid (Dec 2026, staff report).
  const [summaryInView, setSummaryInView] = useState(false);
  const summaryObserver = useRef<IntersectionObserver | null>(null);
  // A callback ref, not an effect: the summary mounts and unmounts with the
  // loading, sold-out and passed states, and the observer has to follow it.
  const orderSummaryRef = useCallback((el: HTMLDivElement | null) => {
    summaryObserver.current?.disconnect();
    summaryObserver.current = null;
    if (!el) {
      setSummaryInView(false);
      return;
    }
    const io = new IntersectionObserver(([entry]) => setSummaryInView(entry.isIntersecting));
    io.observe(el);
    summaryObserver.current = io;
  }, []);
  // Optional gift added to this purchase. Zero unless the buyer says otherwise;
  // it rides on the same card charge and is never taxed.
  const [donationCents, setDonationCents] = useState(0);
  // The promo code the buyer applied, as typed. Quoted through the
  // rate-limited promo-quote function, never the public quote (BRIEF-promo-codes).
  const [promoCode, setPromoCode] = useState<string | null>(null);

  // Card payment for signed-in buyers. Guests get their own card form inside
  // GuestCheckoutForm, alongside the contact fields they still have to fill in.
  const cardRef = useRef<SquareCardFormHandle>(null);
  const [cardReady, setCardReady] = useState(false);

  const [priceTiers, setPriceTiers] = useState<PriceTier[]>([]);
  // Discount rules on this showing or its production. A preview only: the
  // server reads the same table itself and its answer is what is charged.
  const [discountRules, setDiscountRules] = useState<DiscountRule[]>([]);
  const [tierQuantities, setTierQuantities] = useState<Record<string, number>>({});
  const [selectedTierId, setSelectedTierId] = useState<string>('');

  // Per-seat tier mapping for assigned seating: seats.id -> tier (with color)
  const [seatTierMap, setSeatTierMap] = useState<Record<string, { tierId: string; tierName: string; price: number; color: string }>>({});

  const hasTiers = priceTiers.length > 0;
  const isAssignedSeating = showing?.requires_seat_selection;
  const totalSeats = showing?.total_seats || 200;
  const gaAvailable = Math.max(0, totalSeats - ticketsSold);
  // The most one buyer may hold online for this showing: a number staff can set,
  // or null for no cap (showings.max_tickets_per_buyer). Enforced here so nobody
  // fills in the whole form and meets the limit at the pay button — which is what
  // the old hard-coded limit of 4 did. The server applies the same setting, and
  // also counts tickets this buyer already holds, which the page cannot know.
  const buyerLimit: number = (showing as { max_tickets_per_buyer?: number | null } | null)?.max_tickets_per_buyer ?? Infinity;
  const pickCeiling = Math.min(gaAvailable, buyerLimit);

  // Sold out is a different question for each seating model: general admission
  // runs out of capacity, assigned seating runs out of unclaimed seats. Guard on
  // seats.length so an assigned showing whose seat map has not loaded yet does
  // not read as sold out for a moment.
  //
  // A GA tier can also run out on its own (showing_price_tiers.max_tickets):
  // Preferred sells out while General Admission keeps selling. Only when every
  // tier has is there nothing left to buy, and the showing as a whole reads
  // sold out.
  const tierSoldOut = (tierId: string) => tierRoomLeft(tierAvailability, tierId) <= 0;
  const capacitySoldOut = isAssignedSeating
    ? seats.length > 0 && seats.every(s => takenSeatIds.has(s.id))
    : gaAvailable <= 0 || (hasTiers && priceTiers.every(t => tierSoldOut(t.id)));

  // An admin said the house is full, whatever the seat count says. Kept as its
  // own const rather than folded into the line below because the two states
  // are told differently: this one has no reopening promise to make, and may
  // carry the admin's own sentence.
  const manuallySoldOut = isManuallySoldOut(showing);

  // Either is enough to stop a sale, so every branch below asks this one.
  const soldOut = manuallySoldOut || capacitySoldOut;

  useEffect(() => {
    // A different `id` is a different showing, and every piece of state below
    // describes the old one.
    //
    // `loading` starts true and was only ever set false, which was correct
    // while nothing on this page could reach another showing — you arrived
    // once and stayed. The showtime chips changed that, and without this the
    // page keeps rendering the previous showing's date, prices, seat map and
    // order summary for as long as the new fetch takes, under a URL that
    // already says otherwise.
    //
    // That is not only cosmetic. Checkout posts `showing_id: id` — the URL's
    // id — so a purchase begun in that window would be written against the
    // showing the reader navigated *to* while the prices and seats they
    // agreed to belonged to the one they came *from*.
    //
    // The quantities are cleared for the same reason. `tierQuantities` and
    // `selectedSeats` are only ever written when the new showing has tiers or
    // assigned seating, so without an explicit reset a seat picked for
    // Saturday follows the reader to a Sunday that never offered it.
    setLoading(true);
    setUnavailable(false);
    setShowing(null);
    setProduction(null);
    setVenue(null);
    setSiblingShowings([]);
    setPriceTiers([]);
    setDiscountRules([]);
    setTierQuantities({});
    setSelectedTierId('');
    setSeats([]);
    setSeatTierMap({});
    setTakenSeatIds(new Set());
    setSelectedSeats(new Set());
    setGaQuantity(0);
    setTicketsSold(0);
    setTierAvailability(new Map());
    setDonationCents(0);

    // A second navigation while the first load is still in flight would
    // otherwise let the slower one land last and write the wrong showing's
    // data under the right URL.
    let cancelled = false;

    async function load() {
      if (!id) return;
      const [showingRes, tiersRes] = await Promise.all([
        supabase.from('showings').select('*').eq('id', id).single(),
        supabase.from('showing_price_tiers').select('*').eq('showing_id', id).eq('is_active', true).order('display_order'),
      ]);

      if (cancelled) return;

      const s = showingRes.data;
      if (!s) {
        // Not `navigate('/')`. That was a silent redirect: a patron on a
        // shared link landed on the home page with no sentence to say why,
        // and a crawler read it as a soft 404. The read policy on showings
        // lets a past one load (migration 20260909180838), so reaching here
        // means the row is gone or was never public.
        setUnavailable(true);
        setLoading(false);
        return;
      }
      setShowing(s);
      // Not awaited: an offer arriving a beat late is fine, a page held up by it is not.
      void fetchDiscountRules(s).then(setDiscountRules);

      const tiers: PriceTier[] = (tiersRes.data || []).map((t: any) => ({
        id: t.id,
        tier_name: t.tier_name,
        price: Number(t.price),
        display_order: t.display_order,
        color: t.color || null,
      }));
      setPriceTiers(tiers);
      if (tiers.length > 0) {
        setSelectedTierId(tiers[0].id);
        const initial: Record<string, number> = {};
        tiers.forEach(t => initial[t.id] = 0);
        setTierQuantities(initial);
      }

      let type: ProductionType = 'movie';
      let productionPromise;
      if (s.event_id) {
        type = 'event';
        productionPromise = supabase.from('events').select('*').eq('id', s.event_id).single();
      } else if (s.live_performance_id) {
        type = 'concert';
        productionPromise = supabase.from('live_performances').select('*').eq('id', s.live_performance_id).single();
      } else {
        productionPromise = supabase
          .from('movies')
          .select(MOVIE_PUBLIC_COLUMNS)
          .eq('id', s.movie_id)
          .single();
      }
      setProductionType(type);

      // Turned into one real promise here and awaited twice below — the page
      // wants the row, and the showtimes list wants its runtime to resolve
      // each date's end. A PostgREST builder runs its query on every `.then`,
      // so handing the builder itself to both would fetch the production
      // twice.
      const productionRow = productionPromise.then((r: any) => r.data ?? null);

      // Started here rather than after the awaits below so it runs alongside
      // them: it is one more read on a page that already makes four, and it
      // must not add a round trip to the buy flow it sits above.
      const siblingsPromise = fetchSiblingShowings(s, productionRow);

      const venuePromise = s.venue_id
        ? supabase.from('venues').select('*').eq('id', s.venue_id).single()
        : Promise.resolve({ data: null });

      if (s.requires_seat_selection) {
        const [prod, venueRes, seatsRes, availability, siblings] = await Promise.all([
          productionRow,
          venuePromise,
          supabase.from('seats').select('*').order('seat_row').order('seat_number'),
          fetchShowingAvailability(id),
          siblingsPromise,
        ]);
        if (cancelled) return;
        if (!prod) { setUnavailable(true); setLoading(false); return; }
        setProduction(prod);
        setVenue(venueRes.data);
        setSiblingShowings(siblings);
        setSeats(seatsRes.data || []);
        if (availability) {
          setTakenSeatIds(availability.takenSeatIds);
          setTicketsSold(availability.held);
          setTierAvailability(availability.tiers);
        }

        // Resolve per-seat tier mapping. showing_seat_tiers links venue_seats
        // to showing_price_tiers. The customer seat picker uses the global
        // `seats` table — match by row+section+number so we can overlay each
        // seat's tier name, price, and color.
        const tierRows = (tiersRes.data || []) as any[];
        if (tierRows.length > 0) {
          const tierById = new Map<string, { tier_name: string; price: number; color: string }>();
          for (const t of tierRows) {
            tierById.set(t.id, { tier_name: t.tier_name, price: Number(t.price), color: t.color || 'hsl(var(--primary))' });
          }
          const { data: seatTiers } = await supabase
            .from('showing_seat_tiers')
            .select('tier_id, venue_seats!showing_seat_tiers_venue_seat_id_fkey(seat_row, seat_number, section)')
            .eq('showing_id', id);

          const seatByKey = new Map<string, string>();
          for (const seat of (seatsRes.data || []) as any[]) {
            const sec = (seat.section || 'center').toLowerCase();
            seatByKey.set(`${seat.seat_row}|${sec}|${seat.seat_number}`, seat.id);
          }
          const map: Record<string, { tierId: string; tierName: string; price: number; color: string }> = {};
          for (const row of (seatTiers || []) as any[]) {
            const vs = row.venue_seats;
            if (!vs) continue;
            const sec = (vs.section || 'center').toLowerCase();
            const seatId = seatByKey.get(`${vs.seat_row}|${sec}|${vs.seat_number}`);
            const meta = tierById.get(row.tier_id);
            if (seatId && meta) {
              map[seatId] = { tierId: row.tier_id, tierName: meta.tier_name, price: meta.price, color: meta.color };
            }
          }
          if (cancelled) return;
          setSeatTierMap(map);
        }
      } else {
        const [prod, venueRes, availability, siblings] = await Promise.all([
          productionRow,
          venuePromise,
          fetchShowingAvailability(id),
          siblingsPromise,
        ]);
        if (cancelled) return;
        // The showing is readable but its title is not — a movie or event an
        // admin has hidden. Nothing on this page makes sense without a name,
        // and "hidden" is the theatre's decision, so it is the not-found page.
        if (!prod) { setUnavailable(true); setLoading(false); return; }
        setProduction(prod);
        setVenue(venueRes.data);
        setSiblingShowings(siblings);
        if (availability) {
          setTicketsSold(availability.held);
          setTierAvailability(availability.tiers);
        }
      }
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [id, navigate]);

  const toggleSeat = (seatId: string) => {
    if (takenSeatIds.has(seatId)) return;
    setSelectedSeats(prev => {
      const next = new Set(prev);
      if (next.has(seatId)) next.delete(seatId);
      // Taking a seat off is always allowed; adding one past the limit is not.
      else if (prev.size < buyerLimit) next.add(seatId);
      return next;
    });
  };

  const updateTierQty = (tierId: string, delta: number) => {
    setTierQuantities(prev => {
      const current = prev[tierId] || 0;
      // The ceiling is on the ORDER, not on each tier: four Adults and four
      // Students is eight tickets.
      const others = Object.entries(prev).reduce((sum, [id, qty]) => sum + (id === tierId ? 0 : qty), 0);
      // And on the tier, when it has a limit of its own.
      const next = Math.max(0, Math.min(pickCeiling - others, tierRoomLeft(tierAvailability, tierId), current + delta));
      return { ...prev, [tierId]: Math.max(0, next) };
    });
  };

  // How many tickets are picked. Everything about what they cost comes from
  // the database, below.
  const ticketCount = hasTiers
    ? (isAssignedSeating
      ? selectedSeats.size
      : priceTiers.reduce((sum, t) => sum + (tierQuantities[t.id] || 0), 0))
    : (isAssignedSeating ? selectedSeats.size : gaQuantity);

  /**
   * What the buyer asked for, as seats and tiers — never as prices.
   *
   * The same list is sent to the server to buy and to the database to quote,
   * so tampering with it can only change *which* tickets are bought, not what
   * they cost.
   */
  const buildTicketDescriptors = () => {
    const descriptors: { seat_id?: string; tier_id?: string }[] = [];

    if (hasTiers) {
      if (isAssignedSeating) {
        const fallback = priceTiers.reduce((m, t) => (t.price < m.price ? t : m), priceTiers[0]);
        for (const seatId of selectedSeats) {
          descriptors.push({ seat_id: seatId, tier_id: seatTierMap[seatId]?.tierId ?? fallback.id });
        }
      } else {
        for (const tier of priceTiers) {
          const qty = tierQuantities[tier.id] || 0;
          for (let i = 0; i < qty; i++) descriptors.push({ tier_id: tier.id });
        }
      }
    } else if (isAssignedSeating) {
      for (const seatId of selectedSeats) descriptors.push({ seat_id: seatId });
    } else {
      for (let i = 0; i < gaQuantity; i++) descriptors.push({});
    }

    return descriptors;
  };

  // The running total is the database's answer — quote_ticket_order, the same
  // function the server prices with — so the number on screen is the number
  // charged. It carries the discount, the order-level tax and the surcharge a
  // rental production may pass on; nothing is computed here.
  const { quote, error: quoteError, loading: quoting, promo, promoError } = useOrderQuote(
    showing?.id, buildTicketDescriptors(), 'online', 150,
    promoCode ? { code: promoCode, via: 'public' } : null,
  );
  const { subtotal, discount, tax, total, processingFee, grandTotal } = quote;
  // The gift is added to the charge after tax and is never taxed — the tax line
  // above is computed from ticket rows alone and this does not touch it. The
  // server does the same arithmetic and its answer is the one that is charged.
  const chargeTotal = Math.round(grandTotal * 100 + donationCents) / 100;
  // A free ($0) showing has no card step: Square rejects a $0 charge, and the
  // server skips it, so the browser must not ask for a card or send a token.
  // A free showing with a gift attached does have money to move, so it does.
  const isFree = chargeTotal <= 0;


  // One key per purchase attempt. Kept across a repeated submit so the server
  // returns the order it already made instead of charging twice; replaced after
  // a failure, because Square replays the *original* response for a reused key
  // — which would mean a corrected card getting the old decline back.
  const idempotencyKeyRef = useRef(crypto.randomUUID());

  // The bot check, for both the guest form and the signed-in button below.
  // Owned here because this is what submits, and a failed attempt has to ask
  // the widget for a fresh token — the one it sent is spent either way.
  const turnstile = useTurnstileGate();

  const submitPurchase = async (opts: {
    sourceId?: string;
    guest?: {
      name: string;
      email: string;
      phone: string;
      newsletter: boolean;
      smsConsent: boolean;
      donorAddress?: { street: string; city: string; state: string; postalCode: string } | null;
    };
  }) => {
    // A tab left open across the end of the show still holds a rendered buy
    // button: `hasPassed` is computed at render time and nothing re-renders on
    // a timer. The server refuses this anyway (see _shared/pricing.ts), so
    // this exists only to give that case the same sentence as the page rather
    // than a checkout error.
    if (isPast(showing, production)) {
      toast.error(SHOWING_PASSED_MESSAGE);
      return;
    }

    // The same stale-tab case for the walk-in state: an admin flips a free
    // screening to "no ticket needed" while this page is open, and the
    // rendered Reserve button outlives the change. The server refuses it
    // anyway (_shared/pricing.ts) and so does the trigger; this is here so
    // that case gets the page's own sentence rather than a checkout error.
    if (needsNoTicket(showing)) {
      toast.error(NO_TICKET_REQUIRED_MESSAGE);
      return;
    }

    // And for a production whose ticketing moved elsewhere while this page was
    // open. Same shape: the server (price_ticket_order) refuses it regardless;
    // this gives the stale tab the page's own sentence.
    if (!ticketsSoldHere(production)) {
      toast.error(NOT_SOLD_HERE_MESSAGE);
      return;
    }

    // Clear any banner from a previous attempt before this one.
    setPurchaseError(null);
    setPurchasing(true);
    try {
      const data = await invokeFunction<{
        success: boolean;
        order_token: string;
        ticket_count: number;
      }>('ticket-checkout', {
        action: 'create_purchase',
        showing_id: id,
        tickets: buildTicketDescriptors(),
        payment_method: 'card',
        donation_cents: donationCents,
        // Only with a gift, and only if the buyer ticked "Add my mailing
        // address to my donor record" (BRIEF-donor-address).
        donor_address: donationCents > 0 ? opts.guest?.donorAddress ?? null : null,
        source_id: opts.sourceId,
        idempotency_key: idempotencyKeyRef.current,
        turnstile_token: turnstile.token,
        name: opts.guest?.name,
        email: opts.guest?.email || undefined,
        phone: opts.guest?.phone || undefined,
        // Sent as its own field rather than inferred from `phone` being
        // present. A number typed into the box and not consented to must not be
        // texted, and there is no way for the server to tell those apart from
        // the number alone. A signed-in staff purchase sends no guest block at
        // all, so this is undefined there and the server treats it as no
        // consent given.
        sms_consent: opts.guest?.smsConsent === true,
        // Only a code the database accepted. A refused one was already priced
        // out of the total on screen, so sending it would only be refused again.
        promo_code: promo ? promoCode : undefined,
      });

      if (!data?.success) throw new Error('Checkout failed');

      // "1 ticket" / "2 tickets", not "ticket(s)". This was the last place on
      // the site that punted on the plural with parentheses.
      const bought = data.ticket_count === 1 ? '1 ticket' : `${data.ticket_count} tickets`;
      toast.success(
        donationCents > 0
          ? `${bought} purchased — and thank you for your $${(donationCents / 100).toFixed(2)} gift!`
          : `${bought} purchased!`,
      );

      // Fire-and-forget marketing sync (the order itself is recorded
      // server-side by the checkout function).
      //
      // Two paths, because there are two kinds of buyer. A signed-in one has a
      // profile we can enrich — lifetime spend, favourite genre, interest
      // groups — and `syncMailchimpProfile` reads all of it under their own
      // session. A guest has none of that: no session to read a profile with,
      // and `app_config.mailchimp_interests` is not anonymously readable, so
      // the interest-group IDs cannot be resolved either. What a guest does
      // have is the address they just typed and an explicit answer about
      // whether they want email, so they get a plain tagged subscribe.
      //
      // This branch is why the checkbox exists. Before, tagging rode on the
      // signed-in buyer's `marketing_opt_in`; with no patron logins that
      // condition is never true and ticket buyers stopped reaching Mailchimp at
      // all. Consent lives in Mailchimp rather than `profiles.marketing_opt_in`
      // — the same place the footer NewsletterSignup form puts an anonymous
      // visitor's, since neither has a session to write a profile row with.
      const kind =
        productionType === 'movie' ? 'Films'
        : productionType === 'event' ? 'Special Events'
        : 'Live Performances';
      try {
        if (user) {
          void syncMailchimpProfile({
            extraTags: ['ticket-buyer'],
            source: 'showing-checkout',
            addInterests: [kind as any],
          });
        } else if (opts.guest?.newsletter && opts.guest.email) {
          const [first, ...rest] = opts.guest.name.trim().split(/\s+/);
          void subscribeToMailchimp({
            email: opts.guest.email,
            first_name: first ?? '',
            last_name: rest.join(' '),
            // Interests need IDs a guest cannot read, so the production type
            // rides along as a tag instead — same signal, anonymous-safe.
            tags: ['ticket-buyer', kind.toLowerCase().replace(/\s+/g, '-')],
            source: 'showing-checkout',
          });
        }
      } catch { /* noop — marketing must never fail a purchase */ }

      // Land the buyer on the tickets they just bought. Delivery is
      // fire-and-forget, so this is the one moment we can be certain they can
      // see them.
      //
      // Always the public token page, signed in or not. Patrons have no login,
      // so `/my-tickets` would be a page they can never open; and a staff
      // member testing a purchase wants to see the ticket they just made, not
      // their own empty list. One destination, no session required — the same
      // page the confirmation email links to.
      if (data.order_token) navigate(ticketPagePath(data.order_token));
    } catch (err: any) {
      // A failed attempt must not reuse its key — nor its bot-check token,
      // which the server has already spent. Only the widget is reset; what the
      // buyer typed and picked stays as it was.
      idempotencyKeyRef.current = crypto.randomUUID();
      turnstile.refresh();
      // Persistent, high-contrast, by the pay button — not only a toast that
      // disappears before it can be read. The server's own sentence when it has
      // one (it is written for buyers — e.g. a decline, or "Your card was not
      // charged."), a clear actionable fallback otherwise.
      const message =
        typeof err?.message === 'string' && err.message.trim()
          ? err.message
          : "We couldn't complete your purchase. Your card was not charged — please check your card details and try again.";
      setPurchaseError(message);
      toast.error(message);

      // Every rejection on availability grounds — a seat taken a moment ago, or
      // the last tickets going to someone else — means this page is now showing
      // stale availability. Re-read it so the seat map greys out the seat that
      // was just lost and the quantity ceiling drops, instead of leaving the
      // buyer to retry the identical order and be refused identically.
      const availability = await fetchShowingAvailability(id!);
      if (availability) {
        setTakenSeatIds(availability.takenSeatIds);
        setTicketsSold(availability.held);
        setTierAvailability(availability.tiers);
        setSelectedSeats(prev => {
          const next = new Set(prev);
          for (const seatId of prev) {
            if (availability.takenSeatIds.has(seatId)) next.delete(seatId);
          }
          return next;
        });
        setGaQuantity(q => Math.min(q, availability.available));
        setTierQuantities(prev => {
          // Trim the tier spread down to what is actually left, largest tiers
          // first, so the running total can never exceed the new ceiling —
          // and each tier down to its own limit, which is the usual reason
          // for this refusal on a tiered night ("Preferred is sold out").
          let budget = availability.available;
          const next: Record<string, number> = {};
          for (const tier of priceTiers) {
            const want = prev[tier.id] || 0;
            const give = Math.min(want, budget, tierRoomLeft(availability.tiers, tier.id));
            next[tier.id] = give;
            budget -= give;
          }
          return next;
        });
      }
    } finally {
      setPurchasing(false);
    }
  };

  const handleGuestPurchase = (
    guestInfo: {
      name: string;
      email: string;
      phone: string;
      newsletter: boolean;
      smsConsent: boolean;
      donorAddress: { street: string; city: string; state: string; postalCode: string } | null;
    },
    sourceId: string,
  ) => {
    if (ticketCount === 0) { toast.error('Please select at least one ticket'); return; }
    void submitPurchase({ sourceId, guest: guestInfo });
  };

  const handlePurchase = async () => {
    if (!user) { navigate('/auth?redirect=' + encodeURIComponent(window.location.pathname + window.location.search)); return; }
    if (ticketCount === 0) { toast.error('Please select at least one ticket'); return; }
    if (turnstile.waiting) return;

    if (isFree) { await submitPurchase({}); return; }

    if (!cardRef.current) { toast.error('The card form is not ready yet.'); return; }

    let sourceId: string;
    try {
      sourceId = await cardRef.current.tokenize();
    } catch (err: any) {
      toast.error(err.message || 'Please check your card details.');
      return;
    }

    await submitPurchase({ sourceId });
  };

  if (loading) {
    return <div className="container py-16 text-center text-muted-foreground">Loading...</div>;
  }

  if (unavailable || !showing) {
    return <ShowingUnavailable />;
  }

  const meta = getProductionMeta(productionType);
  const Icon = meta.icon;

  // Whether this page can still sell anything. Computed after the loading
  // guard above so the film's runtime is in hand: the cutoff is the end of the
  // show, and that end falls back to production.duration_minutes (film or event).
  const hasPassed = isPast(showing, production);
  // Cancelled outranks passed: a cancelled night did not play, so "has
  // passed" would be the wrong sentence once its date goes by.
  const isCancelled = !!showing.cancelled_at;
  // From the screened-films archive: a date, not a time, and never a sale.
  const isArchival = !!showing.is_archival;
  // Free and open: no purchase panel at all. Read from the showing row rather
  // than inferred from a $0 price — a $0 showing with this false is still
  // ticketed, and the reserve flow it gets is the correct one. See
  // src/lib/purchasable.ts.
  const noTicket = needsNoTicket(showing);
  // Sold somewhere else, or not at all: the production's answer, so every date
  // of a festival film says the same thing. Like `noTicket`, this replaces the
  // purchase panel with a notice and takes the price, the offers and the
  // sold-out badge with it — all of them describe a sale this page cannot make.
  const soldHere = ticketsSoldHere(production);
  // Trailer/poster come from the production row we already fetched — no extra
  // query. When neither exists we keep the small type-icon tile instead of
  // reserving a media column for nothing.
  const posterLoads = !!production?.poster_url && brokenPoster !== production.poster_url;
  const hasMedia = !!(production?.trailer_url || posterLoads);
  // An archive film with nothing to show gets a title card in the media column,
  // so the archive page keeps the poster layout. Archive-only films have no
  // poster of their own; a dead poster URL counts as none.
  const archiveTitleCard = isArchival && !hasMedia;

  // What the meta line says this costs.
  //
  // "$0.00 per ticket" is a true sentence about a walk-in night and a useless
  // one — it describes a ticket that does not exist. Tiers are unreachable
  // here: the flag requires ticket_price = 0 and the tier trigger refuses a
  // priced tier, so this branch is checked first rather than merged into the
  // ternary below.
  const priceDisplay = !soldHere
    ? (production?.ticket_type === 'rsvp' ? 'Tickets sold elsewhere' : 'Not ticketed')
    : noTicket
    ? 'Free — no ticket needed'
    : hasTiers
      ? `$${Math.min(...priceTiers.map(t => t.price)).toFixed(2)}–$${Math.max(...priceTiers.map(t => t.price)).toFixed(2)}`
      : `$${Number(showing.ticket_price).toFixed(2)} per ticket`;

  return (
    // Extra bottom padding on mobile clears the sticky order bar below.
    <div className="container py-8 px-4 max-w-5xl pb-28 lg:pb-8">
      <SEO
        title={showingTitle(production?.title ?? 'Showing', formatShowtime(showing.start_time, 'MMM d, yyyy'))}
        description={
          // Must be plain text. A meta description containing <p> is a bug —
          // it is what a search result and a shared link preview print.
          toMetaDescription(production?.description) ||
          (showing.is_archival
            ? `${production?.title ?? 'This film'} played at the Kenworthy in Moscow, Idaho on ${formatShowtime(showing.start_time, 'MMMM d, yyyy')}. From the Kenworthy's screening archive.`
            : `Tickets for ${production?.title ?? 'this showing'} at Kenworthy Performing Arts Centre in Moscow, Idaho on ${formatShowtime(showing.start_time, 'MMMM d, yyyy')}.`)
        }
        ogType="event"
        image={production?.poster_url || undefined}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Event",
          name: production?.title,
          startDate: showing.start_time,
          eventStatus: "https://schema.org/EventScheduled",
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          image: production?.poster_url || undefined,
          // Structured data, read by crawlers rather than rendered — markup
          // here would be indexed as part of the description text.
          description: htmlToPlainText(production?.description) || undefined,
          location: {
            "@type": "Place",
            name: venue?.name || "Kenworthy Performing Arts Centre",
            address: {
              "@type": "PostalAddress",
              streetAddress: "508 S Main St",
              addressLocality: "Moscow",
              addressRegion: "ID",
              postalCode: "83843",
              addressCountry: "US",
            },
          },
          organizer: {
            "@type": "Organization",
            name: "Kenworthy Performing Arts Centre",
            url: `${SITE_URL}/`,
          },
        }}
      />
      {/* Production info */}
      <div className="mb-8">
        <Button
          variant="ghost"
          size="sm"
          // An archive page is reached from /history: go back there (to the same
          // spot in the table when we came from it), not to the home page.
          onClick={() =>
            isArchival
              ? (window.history.state?.idx ?? 0) > 0
                ? navigate(-1)
                : navigate('/history')
              : navigate('/')
          }
          className="mb-4"
        >
          ← Back
        </Button>
        {isArchival && <ArchiveBand />}
        <div className={hasMedia || archiveTitleCard ? 'grid gap-6 md:grid-cols-[minmax(0,26rem)_1fr] md:items-start' : 'flex items-start gap-4'}>
          {archiveTitleCard ? (
            <ArchiveTitleCard
              title={production?.title ?? 'Untitled'}
              releaseYear={production?.release_year}
              playedOn={formatShowtime(showing.start_time, 'MMMM d, yyyy')}
              venueName={kenworthyNameOn(formatShowtime(showing.start_time, 'yyyy-MM-dd'))}
              className="mx-auto max-w-xs md:max-w-none"
            />
          ) : hasMedia ? (
            <ProductionMedia
              title={production?.title ?? meta.label}
              type={productionType}
              posterUrl={production?.poster_url}
              trailerUrl={production?.trailer_url}
              aspect="auto"
              fallback="none"
              // An archive poster is softly toned, like an old print.
              posterClassName={isArchival ? 'sepia-[.3]' : undefined}
              onPosterError={() => setBrokenPoster(production?.poster_url ?? null)}
              className="rounded-lg overflow-hidden border border-border"
            />
          ) : (
            <div className="h-16 w-16 rounded-lg bg-secondary flex items-center justify-center shrink-0">
              <Icon className="h-8 w-8 text-primary" />
            </div>
          )}
          <div>
            {/* Wraps so a long title's badges drop below it on a phone instead
                of widening the page (seen at 360px on a 70-character title). */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h1 className="min-w-0 break-words font-display text-3xl font-bold">{production?.title}</h1>
              <span className="text-xs bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full font-medium">
                {meta.label}
              </span>
              {isArchival && (
                <span className="text-xs bg-accent/15 text-accent border border-accent/40 px-2 py-0.5 rounded-full font-medium">
                  Archive
                </span>
              )}
              {/* Not on a walk-in night. `soldOut` is a capacity answer and
                  capacity is not what limits a showing that sells nothing —
                  an old row still flagged for assigned seating would otherwise
                  print "Sold Out" over a screening anyone can walk into. */}
              {soldOut && !noTicket && soldHere && (
                <span className="text-xs bg-destructive/15 text-destructive px-2 py-0.5 rounded-full font-semibold uppercase tracking-wide">
                  Sold Out
                </span>
              )}
            </div>
            <ProductionMetaBadges
              rating={production?.rating}
              genre={production?.genre}
              durationMinutes={displayedRuntime(production)}
              className="mt-2"
            />
            {productionType === 'movie' && (production?.director || production?.cast_members) && (
              <dl className="mt-2 text-sm text-muted-foreground space-y-0.5 max-w-2xl">
                {production.director && (
                  <div><dt className="inline font-semibold text-foreground">Directed by </dt><dd className="inline">{production.director}</dd></div>
                )}
                {production.cast_members && (
                  <div><dt className="inline font-semibold text-foreground">Cast </dt><dd className="inline">{production.cast_members}</dd></div>
                )}
              </dl>
            )}
            <RichText
              html={production?.description}
              className="text-sm text-muted-foreground mt-2 max-w-2xl"
            />
            <div className="flex flex-wrap gap-3 mt-3 text-muted-foreground text-sm">
              <span className="flex items-center gap-1">
                <Calendar className="h-4 w-4" /> {formatShowtime(showing.start_time, 'EEEE, MMMM d, yyyy')}
              </span>
              {/* Not for an archival showing: its 7:00 PM is a placeholder. */}
              {!isArchival && (
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4" /> {formatShowtime(showing.start_time, 'h:mm a')}
                </span>
              )}
              {/* No icon here on purpose: priceDisplay already starts with a
                  "$", and a DollarSign glyph in front of it rendered
                  "$ $10.00 per ticket". The currency symbol in the string is
                  the one that has to stay — it is what every other price in
                  the app is formatted with. */}
              {!isArchival && <span className="flex items-center gap-1">{priceDisplay}</span>}
              {venue && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-4 w-4" /> {venue.name}
                </span>
              )}
            </div>
            {/* The offer, said once where the price is. Hidden on a walk-in night:
                there is nothing to buy, so nothing to save on. */}
            {!noTicket && soldHere && !isArchival && discountRules.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {discountRules.map((rule) => (
                  <span
                    key={rule.id}
                    className="text-sm bg-secondary text-secondary-foreground px-3 py-1 rounded-full font-medium"
                  >
                    {describeOffer(rule)}
                  </span>
                ))}
              </div>
            )}
            {/* The film's past here. A live showing gets PreviouslyScreened ("last
                played here", and the headline when it has been away for
                decades; its count runs up to the day before). An archive page
                gets ArchiveRun instead: every date it played, each a link. */}
            {productionType === 'movie' && showing.movie_id && isArchival && (
              <ArchiveRun movieId={showing.movie_id} currentShowingId={showing.id} />
            )}
            {productionType === 'movie' && showing.movie_id && !isArchival && (
              <PreviouslyScreened
                movieId={showing.movie_id}
                title={production?.title}
                releaseYear={production?.release_year}
                showingDay={formatShowtime(showing.start_time, 'yyyy-MM-dd')}
              />
            )}
          </div>
        </div>
      </div>

      {/* The rest of the run, above the buy flow rather than beside it: a
          reader who arrived from a listing or a calendar day landed on one
          date of several and the first thing they may want is a different
          one. In `mark` mode the chips are the whole run with tonight filled
          in, so nobody has to work out which of them they are already on.

          It renders on a passed showing too, and is the reason that page is
          no longer a dead end — the heading changes because the list means
          something different there: not "here are the dates" but "that one is
          gone, these are not". A production that plays once renders nothing
          at all; ShowtimeChips returns null when there is no *other* date. */}
      <ShowtimeChips
        headingLevel="h2"
        showings={siblingShowings}
        currentShowingId={showing.id}
        currentMode="mark"
        currentVenueName={venue?.name ?? null}
        headingId="showing-showtimes"
        heading={hasPassed || isCancelled ? 'Upcoming showtimes' : 'Showtimes'}
        className="mt-0 mb-8"
      />

      {/* Everything below is the buy flow, and a past showing has none. The
          block is left at its original indentation rather than shifted a level
          to keep this change legible as the one-line rule it is. */}
      {isCancelled ? (
        <CancelledNotice startTime={showing.start_time} />
      ) : isArchival ? (
        <ArchivalNotice startTime={showing.start_time} />
      ) : hasPassed ? (
        <PassedNotice startTime={showing.start_time} />
      ) : !soldHere ? (
        <ExternalTicketingPanel production={production} productionType={productionType} />
      ) : noTicket ? (
        <FreeAdmissionPanel
          startTime={showing.start_time}
          venueName={venue?.name}
          donationCents={donationCents}
          onDonationChange={setDonationCents}
          defaultEmail={user?.email}
        />
      ) : (
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Seating Map or GA Quantity */}
        {/* min-w-0: a grid item defaults to min-width:auto, so this column
            refused to shrink below the seat map's intrinsic width and dragged
            the whole page sideways on a phone (~740px of horizontal overflow).
            It also starved SeatMap's fit-to-container zoom, which measures this
            element -- given an unconstrained width it never scaled down. */}
        <div className="lg:col-span-2 space-y-6 min-w-0">
          {isAssignedSeating ? (
            <>
              {hasTiers && (
                <Card className="glass">
                  <CardHeader>
                    <CardTitle as="h2" className="font-display text-lg">Seating Tiers</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-3 text-sm">
                      {priceTiers.map(tier => {
                        const t: any = (tier as any);
                        const color = t.color || 'hsl(var(--primary))';
                        return (
                          <div key={tier.id} className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5">
                            <span className="h-4 w-4 rounded-sm border border-border" style={{ backgroundColor: color }} />
                            <span className="font-medium">{tier.tier_name}</span>
                            <span className="text-muted-foreground">${tier.price.toFixed(2)}</span>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-sm text-muted-foreground mt-3">
                      Each seat is colored by its tier. Hover or tap a seat to see its tier and price.
                    </p>
                  </CardContent>
                </Card>
              )}
              <Card className="glass">
                <CardHeader>
                  <CardTitle as="h2" className="font-display text-lg">Select Your Seats</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {soldOut && (
                    <SoldOutNotice
                      assigned
                      manual={manuallySoldOut}
                      message={soldOutMessage(showing)}
                    />
                  )}
                  {/* The map stays visible when the house filled through this
                      system: seeing every seat greyed out explains the state
                      better than hiding it does.

                      It goes when an admin closed the showing by hand, because
                      then the seats are NOT taken — every one of them would
                      render selectable, and a patron could pick four, watch the
                      total add up, and only meet the refusal at the summary.
                      There is nothing truthful for the map to show about a room
                      that filled somewhere else. */}
                  {!manuallySoldOut && (
                  <SeatMap
                    seats={seats}
                    takenSeatIds={takenSeatIds}
                    selectedSeats={selectedSeats}
                    onToggleSeat={toggleSeat}
                    seatTierMeta={hasTiers ? Object.fromEntries(
                      Object.entries(seatTierMap).map(([seatId, t]) => [
                        seatId,
                        { color: t.color, tierName: t.tierName, price: t.price },
                      ]),
                    ) : undefined}
                  />
                  )}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card className="glass">
              <CardHeader>
                <CardTitle as="h2" className="font-display text-lg">General Admission</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  This is a general admission event — seating is first-come, first-served.
                </p>
                {soldOut ? (
                  <SoldOutNotice
                    assigned={false}
                    manual={manuallySoldOut}
                    message={soldOutMessage(showing)}
                  />
                ) : hasTiers ? (
                  <div className="space-y-3">
                    {priceTiers.map(tier => {
                      // A tier that has reached its limit. Shown as closed,
                      // not just labelled: a row identical to the others but
                      // for a greyed-out + read as available (Dec 2026). The
                      // steppers stay only while this buyer still has some of
                      // it in their order, so they can take them back out.
                      const closed = tierSoldOut(tier.id);
                      const inOrder = (tierQuantities[tier.id] || 0) > 0;
                      return (
                      <div
                        key={tier.id}
                        className={`flex items-center justify-between p-4 rounded-lg ${closed ? 'border border-dashed border-border bg-transparent' : 'bg-secondary/50'}`}
                      >
                        <div>
                          <p className={closed ? 'font-medium text-muted-foreground line-through decoration-1' : 'font-medium'}>
                            {tier.tier_name}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            ${tier.price.toFixed(2)}
                          </p>
                        </div>
                        {closed && !inOrder ? (
                          // Said in words, not only by a missing button: a
                          // screen reader hears the tier and that it is gone.
                          <span className="rounded-sm border border-border px-3 py-1.5 text-sm font-semibold uppercase tracking-wide text-foreground">
                            Sold out
                          </span>
                        ) : (
                        <>
                        {/* Named, because the icons are not. These were two
                            unlabelled buttons — a screen reader read "button,
                            button" — and on a general-admission showing they
                            are the only way to add a ticket, so the whole
                            purchase path was unusable. The count between them
                            is a live region for the same reason: pressing +
                            otherwise changes a number nobody is told about. */}
                        <div className="flex items-center gap-3">
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`One fewer ${tier.tier_name} ticket`}
                            onClick={() => updateTierQty(tier.id, -1)}
                            disabled={(tierQuantities[tier.id] || 0) === 0}
                          >
                            <Minus className="h-4 w-4" />
                          </Button>
                          <span
                            role="status"
                            aria-live="polite"
                            aria-atomic="true"
                            className="text-xl font-bold w-8 text-center"
                          >
                            <span className="sr-only">{tier.tier_name}: </span>
                            {tierQuantities[tier.id] || 0}
                          </span>
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`One more ${tier.tier_name} ticket`}
                            onClick={() => updateTierQty(tier.id, 1)}
                            disabled={
                              ticketCount >= pickCeiling
                              || (tierQuantities[tier.id] || 0) >= tierRoomLeft(tierAvailability, tier.id)
                            }
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                        </>
                        )}
                      </div>
                      );
                    })}
                    {/* The remaining-count line is deliberately not rendered.
                        gaAvailable still caps the steppers below and still
                        drives `soldOut`, so the limit is enforced — patrons
                        just aren't shown how thin the house is. */}
                  </div>
                ) : (
                  <div className="flex items-center justify-between p-4 rounded-lg bg-secondary/50">
                    <div>
                      <p className="font-medium">Tickets</p>
                      {/* Remaining count hidden — see the note in the tiered
                          branch above. */}
                    </div>
                    {/* See the note on the tiered stepper above — same fix,
                        same reason. */}
                    <div className="flex items-center gap-3">
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label="One fewer ticket"
                        onClick={() => setGaQuantity(q => Math.max(0, q - 1))}
                        disabled={gaQuantity === 0}
                      >
                        <Minus className="h-4 w-4" />
                      </Button>
                      <span
                        role="status"
                        aria-live="polite"
                        aria-atomic="true"
                        className="text-xl font-bold w-8 text-center"
                      >
                        {gaQuantity}
                        <span className="sr-only"> {gaQuantity === 1 ? 'ticket' : 'tickets'}</span>
                      </span>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label="One more ticket"
                        onClick={() => setGaQuantity(q => Math.min(pickCeiling, q + 1))}
                        disabled={gaQuantity >= pickCeiling}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Checkout */}
        <div id="order-summary" ref={orderSummaryRef} className="scroll-mt-24">
          <Card className="glass lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle as="h2" className="font-display text-lg">Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {soldOut ? (
                <SoldOutNotice
                  assigned={!!isAssignedSeating}
                  manual={manuallySoldOut}
                  message={soldOutMessage(showing)}
                />
              ) : ticketCount === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {isAssignedSeating ? 'Select seats to continue' : 'Add tickets to continue'}
                </p>
              ) : (
                <>
                  <div className="space-y-2 text-sm">
                    {hasTiers ? (
                      isAssignedSeating ? (
                        <>
                          {Array.from(selectedSeats).map(seatId => {
                            const seat = seats.find(s => s.id === seatId);
                            if (!seat) return null;
                            const fallback = priceTiers.reduce((m, t) => (t.price < m.price ? t : m), priceTiers[0]);
                            const meta = seatTierMap[seatId] ?? {
                              tierName: fallback.tier_name,
                              price: fallback.price,
                              color: 'hsl(var(--primary))',
                            };
                            return (
                              <div key={seatId} className="flex items-center justify-between gap-2">
                                <span className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="h-3 w-3 rounded-sm border border-border shrink-0"
                                    style={{ backgroundColor: meta.color }}
                                    aria-hidden
                                  />
                                  <span className="truncate">
                                    Row {seat.seat_row}, Seat {seat.seat_number}
                                    <span className="text-muted-foreground"> · {meta.tierName}</span>
                                  </span>
                                </span>
                                <span className="tabular-nums">${meta.price.toFixed(2)}</span>
                              </div>
                            );
                          })}
                        </>
                      ) : (
                        priceTiers
                          .filter(t => (tierQuantities[t.id] || 0) > 0)
                          .map(tier => (
                            <div key={tier.id} className="flex justify-between">
                              <span>{tier.tier_name} × {tierQuantities[tier.id]}</span>
                              <span>${(tier.price * tierQuantities[tier.id]).toFixed(2)}</span>
                            </div>
                          ))
                      )
                    ) : (
                      isAssignedSeating ? (
                        Array.from(selectedSeats).map(seatId => {
                          const seat = seats.find(s => s.id === seatId);
                          return seat ? (
                            <div key={seatId} className="flex justify-between">
                              <span>Row {seat.seat_row}, Seat {seat.seat_number}</span>
                              <span>${Number(showing.ticket_price).toFixed(2)}</span>
                            </div>
                          ) : null;
                        })
                      ) : (
                        <div className="flex justify-between">
                          <span>General Admission × {gaQuantity}</span>
                          <span>${(gaQuantity * Number(showing.ticket_price)).toFixed(2)}</span>
                        </div>
                      )
                    )}
                  </div>
                  {/* The database's own refusal — sold out, passed, a tier
                      withdrawn — in the summary, before the pay button meets it. */}
                  <CheckoutError message={quoteError} />

                  {ticketCount >= buyerLimit && (
                    <p className="text-sm text-muted-foreground" role="status">
                      {buyerLimit} is the most tickets one buyer can purchase online for this showing.
                      For a larger group, please call the box office.
                    </p>
                  )}
                  <PromoCodeField
                    applied={promoCode}
                    onApply={setPromoCode}
                    onRemove={() => setPromoCode(null)}
                    promo={promo}
                    error={promoError}
                    checking={quoting}
                    disabled={purchasing}
                  />
                  <div className="border-t border-border pt-3 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span>${subtotal.toFixed(2)}</span>
                    </div>
                    {discount && (
                      <div className="flex justify-between text-primary font-medium">
                        <span>{discount.label}</span>
                        <span>−${discount.amount.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Idaho sales tax (6%)</span>
                      <span>${tax.toFixed(2)}</span>
                    </div>
                    {processingFee > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Card processing fee</span>
                        <span>${processingFee.toFixed(2)}</span>
                      </div>
                    )}
                    {donationCents > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Donation (not taxed)</span>
                        <span>${(donationCents / 100).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-base pt-1">
                      <span>Total</span>
                      <span className="text-primary">${chargeTotal.toFixed(2)}</span>
                    </div>
                  </div>

                  <DonationPrompt
                    valueCents={donationCents}
                    onChange={setDonationCents}
                    disabled={purchasing}
                  />

                  {/* No film-pass option here, by design. A pass is a physical
                      card redeemed at the door by a staff scan — it cannot buy
                      a ticket online, and the server refuses the attempt. */}

                  {user ? (
                    <>
                      {!isFree && (
                        <div className="border-t border-border pt-3">
                          <p className="text-sm font-medium mb-3 flex items-center gap-1">
                            <CreditCard className="h-4 w-4" /> Payment
                          </p>
                          <SquareCardForm ref={cardRef} source="ticket-checkout" onReadyChange={setCardReady} />
                        </div>
                      )}
                      <CheckoutTurnstile gate={turnstile} />
                      <CheckoutError message={purchaseError} />
                      <Button
                        className="w-full"
                        size="lg"
                        onClick={handlePurchase}
                        // Not while a quote is in flight: the button names the
                        // amount, and it must be the amount for THIS selection.
                        disabled={purchasing || quoting || !!quoteError || (!isFree && !cardReady) || turnstile.waiting}
                      >
                        <Check className="h-4 w-4 mr-1" />
                        {purchasing
                          ? 'Processing...'
                          : quoting
                            ? 'Pricing…'
                          : turnstile.waitLabel
                            ? turnstile.waitLabel
                          : isFree
                            ? `Reserve ${ticketCount} Ticket(s)`
                            : `Pay $${chargeTotal.toFixed(2)}`}
                      </Button>
                      <p className="text-sm text-muted-foreground text-center">
                        Payments are processed securely by Square. Your card details never reach our servers.
                      </p>
                      {/* A free reservation has nothing to refund, so the
                          line would only be noise there. */}
                      {!isFree && <SalesFinalNote />}
                    </>
                  ) : (
                    <GuestCheckoutForm
                      ticketCount={ticketCount}
                      total={chargeTotal}
                      purchasing={purchasing}
                      donationCents={donationCents}
                      turnstile={turnstile}
                      serverError={purchaseError}
                      onPurchase={handleGuestPurchase}
                    />
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      )}

      {/* Mobile order bar. On phones the summary column stacks below the seat
          map, so the running total and the way to checkout would otherwise be
          a full screen of scrolling away from the seat the buyer just tapped.
          Hidden while the summary itself is on screen: see summaryInView. */}
      {ticketCount > 0 && !soldOut && !hasPassed && !isCancelled && !noTicket && !summaryInView && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-accent/20 glass px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {ticketCount} {ticketCount === 1 ? 'ticket' : 'tickets'}
                {isAssignedSeating && (
                  <span className="text-muted-foreground">
                    {' · '}
                    {Array.from(selectedSeats)
                      .map(seatId => {
                        const seat = seats.find(s => s.id === seatId);
                        return seat ? `${seat.seat_row}${seat.seat_number}` : null;
                      })
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                )}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                Total <span className="text-primary font-semibold">${chargeTotal.toFixed(2)}</span>
              </p>
            </div>
            <Button
              size="lg"
              className="h-12 shrink-0"
              onClick={() =>
                document.getElementById('order-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
            >
              Continue
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
