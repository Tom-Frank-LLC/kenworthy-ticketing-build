import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, ExternalLink, Link2, Plus, Search, Users } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ShowtimeRows } from '@/components/rentals/ShowtimeRows';
import { MarkSignedOffline } from '@/components/contract/MarkSignedOffline';
import { AttendeeSheet } from '@/components/admin/AttendeeSheet';
import { formatShowtime } from '@/lib/datetime';
import { invokeFunction } from '@/lib/functions';
import { cleanShowtimes, readShowtimes, showtimeProblem, type ShowtimeRow } from '@/lib/rentalShowtimes';
import { suggestVariation } from '@/lib/squareVariationMatch';

/**
 * A rental's showtimes, contract signing, unlisted listing and Square link, in
 * one place on the request (BRIEF-rental-will-call).
 *
 * - Showtimes are what the renter asked for, several a day allowed. Editable
 *   until the listing exists; after that, the listing's showings are the record.
 * - "Mark signed (offline)" is for the contracts signed on paper, which is
 *   nearly all of them. It runs the same signing trigger as e-signing, so it
 *   makes the listing too.
 * - The listing is an inactive event with active showings: off the public
 *   site and calendar, in the POS, Presales and the scanner.
 * - Only a rental using Kenworthy's digital ticketing is sold here. One whose
 *   renter sells the tickets is external (info_only): no channel here sells it.
 * - Square: link the item the renter's payment links sell, then match each
 *   showing to a variation. Payment-link buyers then reach the door list.
 */

export interface RentalForPanel {
  id: string;
  event_title: string;
  is_ticketed: boolean | null;
  needs_digital_ticketing?: boolean | null;
  venue_area: string | null;
  showtimes?: unknown;
  ticket_price?: number | string | null;
  proposed_date: string | null;
  event_start_time: string | null;
  contract_status?: string | null;
  signed_at: string | null;
  signed_by_name: string | null;
  signed_offline?: boolean | null;
  signed_pdf_path?: string | null;
  linked_event_id: string | null;
}

interface ListingShowing {
  id: string;
  start_time: string;
  ticket_price: number | string;
  total_seats: number;
  is_active: boolean;
  no_ticket_required: boolean;
}

interface Mapping {
  showing_id: string;
  square_variation_id: string;
  variation_name: string;
  price_cents: number;
}

interface Variation { id: string; name: string; price_cents: number | null }

const money = (v: number | string | null | undefined) => `$${Number(v ?? 0).toFixed(2)}`;

export function RentalListingPanel({ request: r, onChanged }: { request: RentalForPanel; onChanged: () => void }) {
  const ids = useId();
  const isMarquee = r.venue_area === 'marquee';
  const signed = !!r.signed_at || r.contract_status === 'signed';

  // ---- showtimes + price --------------------------------------------------
  const initialShows = (): ShowtimeRow[] => {
    const s = readShowtimes(r.showtimes);
    if (s.length) return s;
    return r.proposed_date && r.event_start_time
      ? [{ date: r.proposed_date, time: r.event_start_time.slice(0, 5) }]
      : [{ date: '', time: '' }];
  };
  const [shows, setShows] = useState<ShowtimeRow[]>(initialShows);
  const [price, setPrice] = useState(r.ticket_price == null ? '' : String(r.ticket_price));
  const [savingShows, setSavingShows] = useState(false);

  async function saveShowtimes() {
    const problem = showtimeProblem(shows);
    if (problem) { toast.error(problem); return; }
    const p = price.trim();
    if (p !== '' && !(Number(p) >= 0)) { toast.error('That ticket price is not valid'); return; }
    const clean = cleanShowtimes(shows);
    const first = clean[0];
    const last = clean[clean.length - 1];
    setSavingShows(true);
    const { data, error } = await supabase
      .from('rental_requests')
      .update({
        showtimes: clean,
        // The single-time columns the contract and invoice still read.
        ...(first ? {
          proposed_date: first.date,
          event_start_time: first.time,
          end_date: last.date !== first.date ? last.date : null,
        } : {}),
        ticket_price: r.is_ticketed && r.needs_digital_ticketing && p !== '' ? Number(p) : null,
      } as any)
      .eq('id', r.id)
      .select('id');
    setSavingShows(false);
    if (error) toast.error(error.message);
    else if (!data?.length) toast.error('Not saved: your account may not be allowed to edit rentals.');
    else { toast.success('Showtimes saved'); onChanged(); }
  }

  // ---- listing ----------------------------------------------------------------
  const [event, setEvent] = useState<{ id: string; title: string; is_active: boolean; square_item_id: string | null; ticket_type: string } | null>(null);
  const [listing, setListing] = useState<ListingShowing[]>([]);
  const [maps, setMaps] = useState<Mapping[]>([]);
  const [busyCreate, setBusyCreate] = useState(false);
  // The door list. Opening it also runs the Square payment-link sync, so this
  // is where a renter's link buyers become ticket holders.
  const [holdersOpen, setHoldersOpen] = useState(false);

  const loadListing = useCallback(async () => {
    if (!r.linked_event_id) { setEvent(null); setListing([]); setMaps([]); return; }
    const [{ data: ev }, { data: sh }] = await Promise.all([
      supabase.from('events').select('id, title, is_active, square_item_id, ticket_type').eq('id', r.linked_event_id).maybeSingle(),
      supabase.from('showings')
        .select('id, start_time, ticket_price, total_seats, is_active, no_ticket_required')
        .eq('event_id', r.linked_event_id)
        .order('start_time'),
    ]);
    setEvent(ev as any);
    setListing((sh ?? []) as ListingShowing[]);
    const showingIds = (sh ?? []).map((s: any) => s.id);
    if (showingIds.length) {
      const { data: m } = await supabase.from('showing_square_variations')
        .select('showing_id, square_variation_id, variation_name, price_cents')
        .in('showing_id', showingIds);
      setMaps((m ?? []) as Mapping[]);
    } else setMaps([]);
  }, [r.linked_event_id]);

  useEffect(() => { loadListing(); }, [loadListing]);

  async function createListing() {
    setBusyCreate(true);
    const { data, error } = await supabase.rpc('create_listing_for_rental' as any, { p_request_id: r.id });
    setBusyCreate(false);
    if (error) toast.error(error.message);
    else if (!data) toast.error('No listing was created.');
    else { toast.success('Unlisted listing created'); onChanged(); }
  }

  // ---- Square -----------------------------------------------------------------
  const [query, setQuery] = useState(r.event_title);
  const [found, setFound] = useState<{ id: string; name: string; variations: number }[] | null>(null);
  const [busySquare, setBusySquare] = useState<string | null>(null);
  const [item, setItem] = useState<{ name: string | null; variations: Variation[] } | null>(null);
  const [choice, setChoice] = useState<Record<string, string>>({});

  const loadItem = useCallback(async (itemId: string) => {
    try {
      const res = await invokeFunction<{ name: string | null; variations: Variation[] }>(
        'square-showing-variations', { action: 'item_variations', square_item_id: itemId });
      setItem(res);
    } catch (e: any) {
      toast.error(`Could not read the Square item: ${e.message}`);
    }
  }, []);

  useEffect(() => {
    if (event?.square_item_id) loadItem(event.square_item_id);
    else setItem(null);
  }, [event?.square_item_id, loadItem]);

  // Pre-select each showing: its current match, else a suggestion by name.
  useEffect(() => {
    if (!item) return;
    const next: Record<string, string> = {};
    for (const s of listing) {
      const mapped = maps.find((m) => m.showing_id === s.id);
      const pick = mapped?.square_variation_id ?? suggestVariation(s.start_time, item.variations)?.id;
      if (pick) next[s.id] = pick;
    }
    setChoice(next);
  }, [item, listing, maps]);

  async function findItems() {
    setBusySquare('find');
    try {
      const res = await invokeFunction<{ items: { id: string; name: string; variations: number }[] }>(
        'square-showing-variations', { action: 'find_items', query });
      setFound(res.items);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusySquare(null);
    }
  }

  async function linkItem(itemId: string) {
    if (!event) return;
    setBusySquare(`link:${itemId}`);
    try {
      await invokeFunction('square-showing-variations', {
        action: 'link_item', kind: 'event', production_id: event.id, square_item_id: itemId,
      });
      toast.success('Linked to the Square item');
      setFound(null);
      await loadListing();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusySquare(null);
    }
  }

  async function saveMatch(showingId: string) {
    const variationId = choice[showingId];
    if (!variationId) return;
    setBusySquare(`map:${showingId}`);
    try {
      const res = await invokeFunction<{ warning?: string }>('square-showing-variations', {
        action: 'map_variation', showing_id: showingId, square_variation_id: variationId,
      });
      if (res.warning) toast.warning(res.warning);
      else toast.success('Matched to the Square variation.');
      await loadListing();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusySquare(null);
    }
  }

  // The existing "create in Square" path, for a rental that sells through us:
  // appends our own variation for each showing not yet matched.
  async function addToSquare() {
    const unmatched = listing.filter((s) => !maps.some((m) => m.showing_id === s.id) && !s.no_ticket_required);
    setBusySquare('ensure');
    let failed = 0;
    for (const s of unmatched) {
      try {
        await invokeFunction('square-showing-variations', { action: 'ensure_showing', showing_id: s.id });
      } catch {
        failed++;
      }
    }
    setBusySquare(null);
    if (failed) toast.error(`${failed} of ${unmatched.length} showtimes did not reach Square.`);
    else toast.success('Showtimes added to the Square item');
    await loadListing();
  }

  const listed = !!r.linked_event_id;
  // Only a listing Kenworthy sells can be sold at the wrong price. An external
  // one (the renter sells, e.g. through Square payment links) sells nowhere here.
  const soldHere = event?.ticket_type === 'ticketed';
  const zeroPriced = soldHere && listing.some((s) => !s.no_ticket_required && Number(s.ticket_price) === 0);

  return (
    <div className="space-y-6">
      {/* Showtimes */}
      <section className="space-y-3" aria-labelledby={`${ids}-shows`}>
        <h3 id={`${ids}-shows`} className="font-display uppercase tracking-wide text-sm">Showtimes</h3>
        {listed ? (
          <p className="font-serif text-sm text-muted-foreground">
            The listing exists, so its showings below are the record. Add or move a showing on the listing.
          </p>
        ) : (
          <>
            <p className="font-serif text-sm text-muted-foreground">
              When the audience comes. The contract Term (staff prep to clean-up) is set on the contract.
            </p>
            <ShowtimeRows rows={shows} onChange={setShows} />
            {r.is_ticketed && r.needs_digital_ticketing && (
              <div className="space-y-1 max-w-xs">
                <Label htmlFor={`${ids}-price`} className="font-serif text-sm">Ticket price ($)</Label>
                <Input id={`${ids}-price`} type="number" min={0} step="0.01" inputMode="decimal"
                  value={price} onChange={(e) => setPrice(e.target.value)} />
              </div>
            )}
            <Button size="sm" onClick={saveShowtimes} disabled={savingShows}>
              {savingShows ? 'Saving…' : 'Save showtimes'}
            </Button>
          </>
        )}
      </section>

      {/* Contract */}
      <section className="space-y-3" aria-labelledby={`${ids}-contract`}>
        <h3 id={`${ids}-contract`} className="font-display uppercase tracking-wide text-sm">Contract</h3>
        {signed ? (
          <p className="font-serif text-sm flex items-center gap-2 flex-wrap">
            <BadgeCheck className="h-4 w-4" aria-hidden />
            Signed {r.signed_at ? formatShowtime(r.signed_at, 'd MMM yyyy') : ''}
            {r.signed_by_name ? ` by ${r.signed_by_name}` : ''}
            <Badge variant="outline">{r.signed_offline ? 'On paper' : r.signed_pdf_path ? 'E-signed' : 'Signed'}</Badge>
          </p>
        ) : (
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-serif text-sm">Not signed.</span>
            <MarkSignedOffline requestId={r.id} isMarquee={isMarquee} onDone={onChanged} />
            <span className="font-serif text-sm text-muted-foreground">For a contract signed on paper.</span>
          </div>
        )}
      </section>

      {/* Listing */}
      {!isMarquee && (
        <section className="space-y-3" aria-labelledby={`${ids}-listing`}>
          <h3 id={`${ids}-listing`} className="font-display uppercase tracking-wide text-sm">Listing</h3>
          {!listed ? (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-serif text-sm">
                No listing yet. One is created automatically when the contract is signed.
              </span>
              <Button size="sm" variant="outline" onClick={createListing} disabled={busyCreate}>
                <Plus className="h-4 w-4 mr-1" /> {busyCreate ? 'Creating…' : 'Create listing now'}
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 flex-wrap">
                <span className="font-serif">{event?.title ?? 'Listing'}</span>
                <Badge variant="outline">{event?.is_active ? 'Public' : 'Unlisted'}</Badge>
                <Badge variant="outline">{soldHere ? 'Sold by Kenworthy' : 'Not sold here'}</Badge>
                {event && (
                  <>
                    <Button asChild size="sm" variant="ghost">
                      <Link to={`/admin/events/${event.id}`}><ExternalLink className="h-4 w-4 mr-1" /> Edit listing</Link>
                    </Button>
                    <Button asChild size="sm" variant="ghost">
                      <Link to={`/admin/showings/new?kind=live&event=${event.id}`}><Plus className="h-4 w-4 mr-1" /> Add showing</Link>
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setHoldersOpen(true)} disabled={!listing.length}>
                      <Users className="h-4 w-4 mr-1" /> Ticket holders
                    </Button>
                  </>
                )}
              </div>
              {!event?.is_active && (
                <p className="font-serif text-sm text-muted-foreground">
                  Unlisted: not on the website or calendar. It shows in Presales and scans at the door.
                  {soldHere ? ' Kenworthy sells its tickets at the POS.' : ' Its tickets are not sold by Kenworthy, online or at the POS.'}
                </p>
              )}
              {listing.length === 0 ? (
                <p className="font-serif text-sm">No showings yet. Add one so the door list has something to show.</p>
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {listing.map((s) => {
                    const m = maps.find((x) => x.showing_id === s.id);
                    return (
                      <li key={s.id} className="p-3 space-y-2">
                        <div className="flex items-center gap-3 flex-wrap font-serif text-sm">
                          <span className="font-medium">{formatShowtime(s.start_time, 'EEE d MMM yyyy, h:mm a')}</span>
                          <span>{s.no_ticket_required ? 'Walk-in, no tickets' : soldHere ? money(s.ticket_price) : 'Tickets sold by the renter'}</span>
                          <span>{s.total_seats} seats</span>
                          {m && <Badge variant="outline">Square: {m.variation_name}</Badge>}
                          <Button asChild size="sm" variant="ghost">
                            <Link to={`/admin/showings/${s.id}`}>Edit</Link>
                          </Button>
                        </div>
                        {item && !s.no_ticket_required && (
                          <div className="flex items-end gap-2 flex-wrap">
                            <div className="space-y-1 min-w-[14rem]">
                              <Label className="font-serif text-xs" htmlFor={`${ids}-v-${s.id}`}>Square variation</Label>
                              <Select value={choice[s.id] ?? ''} onValueChange={(v) => setChoice((c) => ({ ...c, [s.id]: v }))}>
                                <SelectTrigger id={`${ids}-v-${s.id}`}><SelectValue placeholder="Choose a variation" /></SelectTrigger>
                                <SelectContent>
                                  {item.variations.map((v) => (
                                    <SelectItem key={v.id} value={v.id}>
                                      {v.name}{v.price_cents != null ? ` · ${money(v.price_cents / 100)}` : ''}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <Button size="sm" variant="outline"
                              disabled={!choice[s.id] || choice[s.id] === m?.square_variation_id || busySquare === `map:${s.id}`}
                              onClick={() => saveMatch(s.id)}>
                              {m ? 'Change match' : 'Match'}
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {zeroPriced && (
                <p role="status" className="font-serif text-sm">
                  A showing is priced at $0. Match it to its Square variation, or set its price, before it sells.
                </p>
              )}
            </>
          )}
        </section>
      )}

      {/* Square */}
      {listed && event && r.is_ticketed && (
        <section className="space-y-3" aria-labelledby={`${ids}-square`}>
          <h3 id={`${ids}-square`} className="font-display uppercase tracking-wide text-sm">Square</h3>
          {event.square_item_id ? (
            <div className="space-y-2">
              <p className="font-serif text-sm flex items-center gap-2 flex-wrap">
                <Link2 className="h-4 w-4" aria-hidden /> Linked to <span className="font-medium">{item?.name ?? event.square_item_id}</span>.
                {' '}Match each showing to the variation its payment link sells, above.
                Payment-link buyers then appear in Presales and the ticket-holder list.
              </p>
              {/* Our own variations only for a listing we sell; an external
                  one is matched to the renter's variations above. */}
              {soldHere && listing.some((s) => !s.no_ticket_required && !maps.some((m) => m.showing_id === s.id)) && (
                <Button size="sm" variant="outline" onClick={addToSquare} disabled={busySquare === 'ensure'}>
                  {busySquare === 'ensure' ? 'Adding…' : 'Add unmatched showtimes to Square'}
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="font-serif text-sm">
                If the renter sells through a Square payment link, link the Square item it sells.
              </p>
              <form className="flex gap-2 max-w-lg" onSubmit={(e) => { e.preventDefault(); findItems(); }}>
                <Label htmlFor={`${ids}-q`} className="sr-only">Square item name</Label>
                <Input id={`${ids}-q`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Item name in Square" />
                <Button type="submit" size="sm" variant="outline" disabled={busySquare === 'find' || !query.trim()}>
                  <Search className="h-4 w-4 mr-1" /> Find
                </Button>
              </form>
              {found && (found.length === 0 ? (
                <p className="font-serif text-sm">No live Square event item has that name.</p>
              ) : (
                <ul className="space-y-2">
                  {found.map((f) => (
                    <li key={f.id} className="flex items-center gap-3 flex-wrap font-serif text-sm">
                      <span>{f.name}</span>
                      <span className="text-muted-foreground">{f.variations} variation{f.variations === 1 ? '' : 's'}</span>
                      <Button size="sm" variant="outline" onClick={() => linkItem(f.id)} disabled={busySquare === `link:${f.id}`}>
                        Link
                      </Button>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          )}
        </section>
      )}

      {event && (
        <AttendeeSheet
          open={holdersOpen}
          onOpenChange={setHoldersOpen}
          title={event.title}
          showingIds={listing.map(s => s.id)}
          capacity={listing.reduce((sum, s) => sum + (s.total_seats ?? 0), 0)}
        />
      )}
    </div>
  );
}
