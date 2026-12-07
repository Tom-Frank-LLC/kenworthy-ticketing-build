// Online ticket checkout — the one place a ticket can be sold on the web.
//
// What this replaces: both online paths created confirmed, scannable tickets
// without taking any money. The guest path inserted rows from an edge function
// with no card step at all; the signed-in path inserted them straight from the
// browser, which also meant the *browser* decided the price. There was no
// Square code on either path — nothing to switch from sandbox to live.
//
// The order of operations is the fix, and it is the whole design:
//
//     price on the server  ->  write the order as pending  ->  charge Square
//                          ->  confirm the tickets  ->  deliver them
//
// Nothing scannable exists until the money moves. A decline leaves failed rows
// and sends no email. A crash between charge and confirm leaves a pending order
// with a Square payment id on it — recoverable, and never a free ticket.
//
// Both the guest and the signed-in checkout call this. Neither inserts tickets
// any more; the RLS policy that allowed a customer to insert their own ticket
// is dropped in the accompanying migration, so this is the only route left.
//
// Card data never touches this function or this server. The browser hands the
// card to Square's own iframe and sends us a single-use token, which is all
// `source_id` below ever is. (PCI SAQ A-EP.)

import { createClient } from 'npm:@supabase/supabase-js@2.117.2';
import { json, preflight } from '../_shared/http.ts';
import {
  createPayment,
  isChargeableSource,
  loadSquareConfig,
  publishableConfig,
  squareErrorMessage,
  squareFetch,
} from '../_shared/square.ts';
import {
  buildTicketOrder,
  donationGroup,
  loadTicketGroups,
  orderRequestBody,
  processingFeeGroup,
} from '../_shared/square-order.ts';
import { canonicalTier, variationName } from '../_shared/square-catalog.ts';
import {
  PricingError,
  bundledDonationEmailError,
  priceTicketOrder,
  createTicketOrder,
  readDonationCents,
  readPromoCode,
  isPromoRefusal,
  type TicketDescriptor,
} from '../_shared/pricing.ts';
import { deliverConfirmation } from '../_shared/deliver.ts';
import { MAX_TICKETS_PER_REQUEST, ticketLimitError } from '../_shared/ticket_limit.ts';
import { addressColumns, readDonorAddress, settleDonation } from '../_shared/donations.ts';
import {
  EMAIL_RE,
  authenticatedUser,
  contactForUser,
  findOrCreateBuyer,
  findUserByContact,
  readContact,
  type BuyerContact,
} from '../_shared/buyers.ts';
import { LIMITS, RATE_LIMIT_REFUSAL, callerIp, checkRateLimit } from '../_shared/rate_limit.ts';
import { BOT_CHECK_REFUSAL, verifyTurnstile } from '../_shared/turnstile.ts';
import { NOT_CHARGED_FAILURE, PAYMENTS_UNAVAILABLE, publicDeclineMessage } from '../_shared/public_errors.ts';

// Deno globals
declare const Deno: any;

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;


/**
 * How long a pending order holds its seats.
 *
 * A pending row normally lives for the seconds a card charge takes. But if the
 * isolate dies between the insert and the charge, the row stays pending
 * forever — and without an expiry that abandoned row would keep a seat
 * un-sellable and count against the buyer's four-ticket limit for good. After
 * this window a pending row is treated as abandoned: it holds nothing.
 */
const PENDING_HOLD_MS = 15 * 60 * 1000;

/**
 * Caps on the contact a guest types. Far above any real name or address — the
 * form itself stops at 100 / 255 / 20 — and here so one request cannot put
 * kilobytes of text into an auth account, a confirmation email and a donor
 * record. Same figures as the rental form's allowlist.
 */
const CONTACT_CAPS = { name: 200, email: 320, phone: 40 } as const;
const HELD_STATUSES = ['confirmed', 'pending'];

function isHeld(row: { status: string; purchased_at: string }): boolean {
  if (row.status === 'confirmed') return true;
  return Date.now() - new Date(row.purchased_at).getTime() < PENDING_HOLD_MS;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return preflight();

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const square = loadSquareConfig();

  // The browser needs the publishable ids before it can render the card form.
  if (body.action === 'get_config') {
    if (!square.ok) {
      // The detail names environment variables; it is for the log, not the page.
      console.error('[ticket-checkout] get_config:', square.error);
      return json({ error: PAYMENTS_UNAVAILABLE }, 500);
    }
    return json(publishableConfig(square.config));
  }

  if (body.action && body.action !== 'create_purchase') {
    return json({ error: `Unknown action: ${body.action}` }, 400);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // -------------------------------------------------------------------------
  // Request shape
  // -------------------------------------------------------------------------
  const showingId = String(body.showing_id ?? '').trim();
  const descriptors: TicketDescriptor[] = Array.isArray(body.tickets) ? body.tickets : [];
  const sourceId = typeof body.source_id === 'string' ? body.source_id : '';

  // A source, when there is one, must be a card token. "CASH" and "EXTERNAL"
  // are real Square source ids that complete a payment without moving money;
  // only the staff counter may record those. Refused before anything is
  // written, alongside the other request-shape checks.
  if (sourceId && !isChargeableSource(sourceId)) {
    return json({ error: 'Invalid payment source' }, 400);
  }

  // A film pass is a physical object redeemed at the door by a staff scan. It
  // is not stored value and it cannot buy a ticket on the web — that is the
  // rule, and this is where it is enforced rather than merely not offered.
  // Refused up front, before pricing or any write, so a stale browser tab still
  // holding the old checkout UI gets an answer instead of a free ticket.
  if (body.payment_method === 'film_pass' || body.pass_id) {
    return json(
      {
        error:
          'Film passes are redeemed in person at the door, not online. Bring your pass and our staff will scan it.',
      },
      400,
    );
  }

  // An optional gift added at checkout. It is money the buyer chose to give, so
  // unlike the tickets there is nothing to re-derive from the database — but it
  // is still validated here rather than trusted, and it is deliberately kept out
  // of `priceTicketOrder` so it cannot reach the tax base. See Part C of
  // docs/DONATIONS.md.
  const donation = readDonationCents(body.donation_cents);
  if (!donation.ok) return json({ error: donation.error }, 400);
  const donationCents = donation.cents;
  // The donor's mailing address, if they ticked "Add my mailing address to my
  // donor record" beside the gift. Checked here, before any charge, because the
  // gift row is written after the charge and must not then be refused. Kept
  // only with a gift: an address is not asked for on a ticket alone.
  const donorAddress = readDonorAddress(body.donor_address);
  if (!donorAddress.ok) return json({ error: donorAddress.error }, 400);

  // A promo code, if the buyer applied one (BRIEF-promo-codes). Never trusted
  // for anything but its text: the database decides whether it exists, applies
  // here, and has uses left, both when pricing and again as it writes the rows.
  // Guessing codes through this path costs a Turnstile solve per attempt and
  // counts against the checkout rate limit below.
  const promoCode = readPromoCode(body.promo_code);

  if (!showingId) return json({ error: 'Showing is required' }, 400);
  if (descriptors.length === 0) return json({ error: 'Select at least one ticket' }, 400);
  // Only a sanity bound here. The real limit is the showing's own setting
  // (max_tickets_per_buyer, possibly "no cap"), and it cannot be known until the
  // showing has been read — it is applied below, next to the availability checks.
  if (descriptors.length > MAX_TICKETS_PER_REQUEST) {
    return json({ error: 'That is more tickets than one order can carry. Please call the box office.' }, 400);
  }
  // A card source is required only once we know there is money to charge. A
  // free ($0) showing has no card step at all, so it is validated after pricing
  // rather than here — see the post-pricing guard below.

  // One key per checkout attempt, generated by the browser and resent on retry.
  const idempotencyKey = normaliseKey(body.idempotency_key);

  // -------------------------------------------------------------------------
  // The order of everything below, and why
  // -------------------------------------------------------------------------
  //
  //   shape checks (above)  ->  rate limit  ->  replay  ->  Turnstile
  //     ->  price  ->  availability  ->  per-buyer limit
  //     ->  create the buyer's account, if they have none  ->  pending rows
  //     ->  charge  ->  confirm
  //
  // Every refusal that costs nothing comes first, and every refusal at all
  // comes before an account is made. The account used to be created right
  // here, before pricing, so a request that was going to be refused — a bad
  // tier, a sold-out house, a junk body — still left an `email_confirm: true`
  // auth user behind (audit M2, feeding H1). Now a request that fails any check
  // creates nothing.
  //
  // Why the account is still made before the charge, not after it: the pending
  // rows are written before money moves (header), and they carry the owner.
  // `tickets.user_id` is nullable, so the rows *could* be written ownerless and
  // claimed after the charge — but then a paid order whose account creation
  // fails is a paid order with no owner, the replay lookup cannot find it, and
  // delivery reads the owner to address the email. Those are failures that
  // land on someone who has paid. What the later ordering would buy is no
  // account for a declined card, and by this point a declined card has already
  // passed the rate limit, Turnstile and every pricing and availability check —
  // the same bar a successful free reservation clears, and that creates an
  // account legitimately. Not worth a paid order without an owner.

  // Per caller, before anything that costs a round trip. Paid and free alike:
  // a free showing has no card step, which makes it the cheaper one to script.
  const rl = await checkRateLimit(
    admin, req,
    LIMITS.ticketCheckout.bucket, LIMITS.ticketCheckout.limit, LIMITS.ticketCheckout.windowSeconds,
  );
  if (!rl.allowed) return json({ error: RATE_LIMIT_REFUSAL }, 429);

  // -------------------------------------------------------------------------
  // Who is asking — read only. Nobody is created here.
  // -------------------------------------------------------------------------
  const signedIn = await authenticatedUser(createClient, req);
  let contact: BuyerContact = readContact(body);

  if (signedIn) {
    contact = await contactForUser(admin, signedIn.id, contact);
  } else {
    // No name check. It used to be required here and on the form, and it was
    // never worth a rejected purchase — a name is a courtesy for the receipt
    // and for finding someone at the counter, not something delivery depends
    // on. Everything downstream already falls back: buyers.ts names the
    // account after the contact we do have, and the confirmation drops the
    // greeting rather than addressing nobody.
    if (!contact.email && !contact.phone) {
      return json({ error: 'Email or phone is required so we can send your tickets' }, 400);
    }
    if (contact.email && !EMAIL_RE.test(contact.email)) {
      return json({ error: 'Invalid email format' }, 400);
    }
    if (
      contact.name.length > CONTACT_CAPS.name ||
      (contact.email ?? '').length > CONTACT_CAPS.email ||
      (contact.phone ?? '').length > CONTACT_CAPS.phone
    ) {
      return json({ error: 'That name, email or phone number is too long.' }, 400);
    }
  }
  // A gift is not a ticket — see bundledDonationEmailError. The authoritative
  // half of the donation rule: GuestCheckoutForm asks for the address before
  // the pay button so nobody meets this message, but a stale tab or a direct
  // call has to be refused here — same discipline as every other purchase rule
  // on this path, which is priced from the database and never from the request.
  const giftContactError = bundledDonationEmailError(contact.email, donationCents);
  if (giftContactError) return json({ error: giftContactError }, 400);

  // A resubmitted attempt returns the order it already made — before the bot
  // check, because the token that attempt carried has been spent and a replay
  // writes nothing. Matching on the buyer as well as the key means a guessed
  // key reveals nothing.
  const replay = await findExistingOrder(admin, idempotencyKey, signedIn?.id ?? null, contact);
  if (replay) return json(replay);

  // -------------------------------------------------------------------------
  // Bot check — fails closed. See _shared/turnstile.ts.
  // -------------------------------------------------------------------------
  // Signed-in callers too: a session is not proof of a person (any buyer can
  // hold one — audit H1), and the page renders the widget either way.
  const bot = await verifyTurnstile(body.turnstile_token, callerIp(req), {
    whenUnset: 'refuse',
    label: 'ticket-checkout',
  });
  if (!bot.ok) return json({ error: BOT_CHECK_REFUSAL }, 403);

  // -------------------------------------------------------------------------
  // Price it — from the database, never from the request
  // -------------------------------------------------------------------------
  let order;
  try {
    // No buyer yet: a guest's account is resolved further down. Per-buyer code
    // limits are therefore enforced by create_ticket_order, which has it.
    order = await priceTicketOrder(admin, showingId, descriptors, 'online', { code: promoCode });
  } catch (err) {
    // promo_refused lets the page put the sentence beside the code box.
    if (isPromoRefusal(err)) return json({ error: (err as PricingError).message, promo_refused: true }, 400);
    if (err instanceof PricingError) return json({ error: err.message }, 400);
    console.error('[ticket-checkout] pricing failed', err);
    return json({ error: 'Could not price this order' }, 500);
  }

  // What the card is actually charged: the order as priced, plus the gift,
  // added after tax and never taxed. Tax was computed per ticket row inside
  // priceTicketOrder and is untouched by this line — that is the whole of
  // "donations are tax-free" on this path.
  const chargeCents = order.amountCents + donationCents;

  // A charge must carry a Square token; a free ($0) showing must not need one.
  // (Square rejects a $0 charge outright — "below the minimum" — which is why
  // free tickets skip Square entirely, below.) A free showing with a donation
  // attached has a real amount to charge, so it needs a card like any other.
  if (chargeCents > 0 && !sourceId) {
    return json({ error: 'Missing payment source' }, 400);
  }

  // -------------------------------------------------------------------------
  // Availability and limits
  // -------------------------------------------------------------------------
  const seatIds = order.tickets.map((t) => t.seat_id).filter((id): id is string => !!id);

  if (seatIds.length > 0) {
    if (new Set(seatIds).size !== seatIds.length) {
      return json({ error: 'The same seat was selected twice' }, 400);
    }
    const { data: taken } = await admin
      .from('tickets')
      .select('seat_id, status, purchased_at')
      .eq('showing_id', showingId)
      .in('seat_id', seatIds)
      .in('status', HELD_STATUSES);
    if ((taken || []).filter(isHeld).length > 0) {
      return json({ error: 'Someone just took one of those seats. Please pick again.' }, 409);
    }
  } else if (order.showing.requires_seat_selection) {
    return json({ error: 'This showing requires seat selection' }, 400);
  } else {
    const { data: soldRows } = await admin
      .from('tickets')
      .select('id, status, purchased_at, tier_id')
      .eq('showing_id', showingId)
      .in('status', HELD_STATUSES);
    const heldRows = (soldRows || []).filter(isHeld);
    if (heldRows.length + order.tickets.length > order.showing.total_seats) {
      return json({ error: 'Not enough tickets left for this showing' }, 409);
    }

    // A tier's own limit (showing_price_tiers.max_tickets): a block like
    // Preferred Seating that sells out before the rest of the house. Advisory,
    // like the check above — enforce_showing_capacity() is what refuses, under
    // a lock — but it lets this refusal come before the buyer's account is
    // created, and say how many are left. Tiers come from the priced order, so
    // a seat's own tier mapping has already been applied.
    const wanted = new Map<string, number>();
    for (const t of order.tickets) {
      if (t.tier_id) wanted.set(t.tier_id, (wanted.get(t.tier_id) ?? 0) + 1);
    }
    if (wanted.size > 0) {
      const { data: limited } = await admin
        .from('showing_price_tiers')
        .select('id, tier_name, max_tickets')
        .in('id', [...wanted.keys()])
        .not('max_tickets', 'is', null);
      for (const tier of (limited || []) as { id: string; tier_name: string; max_tickets: number }[]) {
        const left = Math.max(0, tier.max_tickets - heldRows.filter((r) => r.tier_id === tier.id).length);
        if ((wanted.get(tier.id) ?? 0) > left) {
          return json({
            error: left === 0
              ? `${tier.tier_name} is sold out for this showing.`
              : `Only ${left} ${tier.tier_name} ticket${left === 1 ? ' is' : 's are'} left for this showing.`,
          }, 409);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // The per-buyer limit, then — only now — the buyer's account
  // -------------------------------------------------------------------------
  // Checked against the account the contact already has, if any. A buyer with
  // no account holds nothing, so their limit check needs no account to exist —
  // which is what lets the refusal come before anything is created.
  const existingUserId = signedIn
    ? signedIn.id
    : await findUserByContact(admin, contact.email, contact.phone);

  const heldBy = async (ownerId: string | null) => {
    if (!ownerId) return 0;
    const { data: ownRows } = await admin
      .from('tickets')
      .select('id, status, purchased_at')
      .eq('showing_id', showingId)
      .eq('user_id', ownerId)
      .in('status', HELD_STATUSES);
    return (ownRows || []).filter(isHeld).length;
  };

  const limitError = ticketLimitError(
    order.showing.max_tickets_per_buyer,
    await heldBy(existingUserId),
    order.tickets.length,
  );
  if (limitError) return json({ error: limitError }, 400);

  let userId: string;
  // Whether this purchase silently created an account. The confirmation email
  // uses it to decide whether to offer a password-set link, so a returning
  // customer is not told an account was made for them.
  let accountCreated = false;

  if (existingUserId) {
    userId = existingUserId;
  } else {
    try {
      const buyer = await findOrCreateBuyer(admin, contact);
      userId = buyer.userId;
      accountCreated = buyer.created;
    } catch (err) {
      // GoTrue's own sentence ("A user with this phone number has already been
      // registered", …) goes to the log. The buyer has not been charged.
      console.error('[ticket-checkout] buyer resolution failed', err);
      return json({ error: NOT_CHARGED_FAILURE }, 500);
    }

    // findOrCreateBuyer looks again before it creates, and can find an account
    // the first lookup missed (one made a moment ago by a parallel request). An
    // account it found rather than made may hold tickets already.
    if (!accountCreated) {
      const raced = ticketLimitError(
        order.showing.max_tickets_per_buyer,
        await heldBy(userId),
        order.tickets.length,
      );
      if (raced) return json({ error: raced }, 400);
    }
  }

  // -------------------------------------------------------------------------
  // Write the order as pending
  // -------------------------------------------------------------------------
  const orderToken = crypto.randomUUID();

  // Priced and written by the database in one statement. Nothing about the
  // price is sent: the function derives it again from the same tables the
  // quote above read, so what is stored is what was quoted unless a rule or a
  // tier changed in between — which the check after the insert catches.
  const made = await createTicketOrder(admin, {
    showingId,
    descriptors,
    paymentMethod: 'online',
    userId,
    orderToken,
    status: 'pending',
    idempotencyKey,
    // Written with the order, not just passed to the send, so a resend later
    // can honour what the buyer actually answered instead of falling back to
    // whatever number is on file. Strict boolean: the form always asks, so
    // anything the client omits is a no rather than an unknown.
    smsConsent: body.sms_consent === true,
    promoCode,
  });
  if ('refused' in made && made.refused.code === 'PT422') {
    // The code was fine when priced and is not now: its last use went to
    // another buyer a moment ago, this buyer has used it up, or an admin
    // switched it off. Their sentence, and that nothing was charged.
    return json({ error: `${made.refused.message} Your card was not charged.`, promo_refused: true }, 409);
  }
  if ('refused' in made) {
    // The availability checks above are advisory; the capacity trigger is
    // what actually refuses to oversell, and it says so with PT409 — the same
    // code a manual sold-out uses. Both are a 409 with the database's sentence.
    // Nothing has been charged: the card is not touched until after this.
    return json({ error: made.refused.message }, made.refused.code === 'PT409' ? 409 : 400);
  }
  const insertErr = 'error' in made ? made.error : null;
  const created: any[] | null = 'rows' in made ? made.rows : null;

  if (insertErr || !created || created.length === 0) {
    console.error('[ticket-checkout] pending insert failed', insertErr);

    // The availability checks above are advisory: they read, then this inserts,
    // and another order can land in between. The database is what actually
    // refuses to oversell, so the two codes below are that race being caught
    // rather than an unexpected failure — they deserve the same answer the
    // advisory check would have given, not a generic 500. Nothing has been
    // charged at this point: the card is not touched until after this insert.
    const code = (insertErr as any)?.code;

    // PT409 — the capacity trigger in
    // migrations/20260812170000_showing_capacity_enforcement.sql.
    if (code === 'PT409') {
      return json({ error: 'This showing just sold out. Your card was not charged.' }, 409);
    }

    // PT422 — enforce_ticket_order_totals: the rows we wrote do not sum to
    // Square's tax on the order, or to what the order's discount rule allows. That is this function's arithmetic and the
    // database's having drifted apart, never anything the buyer did, so it is
    // logged loudly and they are told only what matters to them.
    if (code === 'PT422') {
      // The one way a buyer can reach this honestly: a discount's window closed,
      // or an admin switched it off, between pricing and this insert. The
      // database says so in plain words; anything else is our arithmetic.
      const message = String((insertErr as any)?.message ?? '');
      if (/^That discount/.test(message)) {
        return json({ error: `${message} Please review your order and try again. Your card was not charged.` }, 409);
      }
      console.error('[ticket-checkout] ORDER TOTALS MISMATCH — pricing.ts and the database disagree', insertErr);
      return json({ error: 'We could not price this order. Your card was not charged.' }, 500);
    }

    // 23505 — UNIQUE(showing_id, seat_id): someone confirmed one of these seats
    // in the last few milliseconds. This is the case that previously reached the
    // buyer as an opaque 500.
    if (code === '23505') {
      return json({ error: 'Someone just took one of those seats. Please pick again.' }, 409);
    }

    return json({ error: 'Could not start this purchase. Please try again.' }, 500);
  }

  const ticketIds = created.map((t: any) => t.id);
  const failOrder = async (reason: string) => {
    await admin
      .from('tickets')
      .update({ status: 'failed', payment_error: reason.slice(0, 500) })
      .in('id', ticketIds);
  };

  // The rows are the charge: refunds, cash recording and reconciliation all
  // re-read SUM(total_price), and the database — not this function — has the
  // last word on what each row holds. So before any money moves, the rows as
  // stored must add up to the amount about to be charged. Nothing should ever
  // trip this; it exists because the day the two copies of the pricing rules
  // drift, the alternative is a customer charged a number our own records
  // cannot account for.
  const storedCents = created.reduce(
    (sum: number, t: any) => sum + Math.round(Number(t.total_price) * 100),
    0,
  );
  const pricedTicketCents = Math.round(order.total * 100);
  if (storedCents !== pricedTicketCents) {
    console.error(
      `[ticket-checkout] stored rows total ${storedCents} but the order was priced at ${pricedTicketCents}; refusing to charge`,
    );
    await failOrder('Stored ticket totals did not match the priced order');
    return json({ error: 'We could not price this order. Your card was not charged.' }, 500);
  }

  // -------------------------------------------------------------------------
  // Take the money
  // -------------------------------------------------------------------------
  let receiptUrl: string | null = null;
  let paymentId: string | null = null;

  if (chargeCents === 0) {
    // Free showing and no gift — no money moves, so Square is skipped entirely
    // (it rejects a $0 charge). The tickets are still confirmed below, so the
    // seat is held, counts toward capacity, and scans at the door.
    // paymentId/receiptUrl stay null, exactly as they would for a comp.
  } else {
    if (!square.ok) {
      console.error('[ticket-checkout]', square.error);
      await failOrder(square.error);
      return json({ error: PAYMENTS_UNAVAILABLE }, 500);
    }

    // -----------------------------------------------------------------------
    // Register the sale as an Order first, so it carries catalogued line items.
    //
    // A bare payment records an amount and a note and nothing else: no item, no
    // category, no tax attribution. 99.7% of this account's line items carry a
    // catalog_object_id and ours carried none, which is why per-title and
    // per-showtime revenue was invisible and the two ledgers agreed only on the
    // grand total (docs/SQUARE-TRANSACTION-CONVENTIONS.md).
    //
    // The order is best-effort. If anything about it disagrees with our own
    // arithmetic we fall back to the bare payment rather than risk charging a
    // different number than the site quoted — attribution is worth a lot, but
    // not a cent of somebody's money.
    let squareOrderId: string | undefined;
    try {
      const groups = await loadTicketGroups(admin, showingId, order, {
        canonicalTier,
        variationName,
        timeZone: Deno.env.get('VENUE_TIME_ZONE') || undefined,
      });
      if (order.processingFee > 0) groups.push(processingFeeGroup(Math.round(order.processingFee * 100)));
      if (donationCents > 0) groups.push(donationGroup(donationCents));

      const built = buildTicketOrder(groups);
      if (built.adHocGroups > 0) {
        // Sells fine, reports badly: no item-sales or category rollup for these
        // tiers. Worth a line in the log rather than silence.
        console.warn(
          `[ticket-checkout] ${built.adHocGroups} tier(s) had no Square variation for showing ${showingId}; billed as ad-hoc lines`,
        );
      }

      if (built.expectedTotalCents !== chargeCents) {
        // Our own two calculations disagree. Do not send it.
        console.error(
          `[ticket-checkout] order build total ${built.expectedTotalCents} != charge ${chargeCents}; falling back to a bare payment`,
        );
      } else {
        const created = await squareFetch(square.config, '/orders', {
          method: 'POST',
          body: orderRequestBody({
            locationId: square.config.locationId,
            referenceId: orderToken,
            built,
            idempotencyKey: `order-${idempotencyKey}`,
            // No fulfillment. PICKUP also works and would carry the buyer's
            // name, but a paid pickup order stays OPEN in Square — measured —
            // so every online sale would leave a phantom unfulfilled pickup on
            // the theatre's Orders screen. The buyer's email already reaches
            // Square on the payment (`buyer_email_address`), and the line item
            // already names the showtime, so the fulfillment bought us little
            // and cost operational noise.
            fulfillment: 'NONE',
            buyerEmail: contact.email,
            buyerName: contact.name,
          }),
        });
        const squareTotal = created.data?.order?.total_money?.amount;
        if (!created.ok || !created.data?.order?.id) {
          console.error('[ticket-checkout] order create failed', created.status, JSON.stringify(created.data));
        } else if (squareTotal !== chargeCents) {
          // Square totalled it differently. Charging the order would take the
          // wrong amount; charging our amount against it would leave it
          // part-paid. Neither is acceptable, so the order is abandoned — it
          // bills nobody on its own — and the payment goes through bare.
          console.error(
            `[ticket-checkout] Square totalled ${squareTotal} but we charge ${chargeCents}; abandoning order ${created.data.order.id}`,
          );
        } else {
          squareOrderId = created.data.order.id;
        }
      }
    } catch (err) {
      console.error('[ticket-checkout] order build threw, falling back to bare payment', err);
    }

    try {
      const result = await createPayment(square.config, {
        sourceId,
        amountCents: chargeCents,
        idempotencyKey,
        orderId: squareOrderId,
        referenceId: orderToken,
        note: donationCents > 0
          ? `${order.productionTitle} — ${created.length} ticket(s) + $${(donationCents / 100).toFixed(2)} donation`
          : `${order.productionTitle} — ${created.length} ticket(s)`,
        buyerEmail: contact.email,
      });

      if (!result.ok || !result.data?.payment) {
        // Square's own detail is kept on the rows for staff; the buyer gets a
        // sentence they can act on (see _shared/public_errors.ts).
        console.error('[ticket-checkout] Square declined', JSON.stringify(result.data));
        await failOrder(squareErrorMessage(result.data));
        return json({ error: publicDeclineMessage(result.data) }, 400);
      }

      const payment = result.data.payment;
      if (payment.status && payment.status !== 'COMPLETED') {
        // Nothing scannable for a payment that has not actually completed.
        const message = `Payment did not complete (${payment.status}).`;
        await failOrder(message);
        return json({ error: message }, 400);
      }

      paymentId = payment.id ?? null;
      receiptUrl = payment.receipt_url ?? null;
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Payment failed';
      console.error('[ticket-checkout] payment threw', err);
      await failOrder(reason);
      return json({ error: 'Payment could not be processed. Your card was not charged.' }, 500);
    }
  }

  // -------------------------------------------------------------------------
  // Paid — now the tickets become real
  // -------------------------------------------------------------------------
  const { error: confirmErr } = await admin
    .from('tickets')
    .update({
      status: 'confirmed',
      square_payment_id: paymentId,
      square_receipt_url: receiptUrl,
      payment_error: null,
    })
    .in('id', ticketIds);

  if (confirmErr) {
    // The card *was* charged. Say so plainly and leave the rows pending with
    // the payment id attached, rather than pretending the sale failed.
    console.error('[ticket-checkout] confirm failed after charge', confirmErr, { paymentId });
    return json(
      {
        error:
          'Your payment went through but we could not finish issuing the tickets. Please contact the box office — do not pay again.',
        square_payment_id: paymentId,
      },
      500,
    );
  }

  // -------------------------------------------------------------------------
  // The gift, if there was one
  // -------------------------------------------------------------------------
  // Recorded as a donations row rather than as ticket revenue: that is what
  // makes it contribution income in the QuickBooks export (donation_designation,
  // no sales tax) and what carries it to Little Green Light as a gift. It is
  // written after the charge, because a gift that was never paid for is not a
  // gift, and its failure can never fail a purchase — the card has already been
  // charged for it, so the money is ours either way and the row is recoverable
  // from the Square payment id in the log line below.
  let donationId: string | null = null;
  if (donationCents > 0) {
    const { data: donationRow, error: donationErr } = await admin
      .from('donations')
      .insert({
        amount_cents: donationCents,
        donor_name: contact.name || 'Kenworthy patron',
        donor_email: contact.email || null,
        donor_phone: contact.phone || null,
        ...addressColumns(donorAddress.address),
        status: 'completed',
        source: 'ticket_checkout',
        payment_channel: 'online',
        user_id: userId,
        order_token: orderToken,
        showing_id: showingId,
        square_payment_id: paymentId,
        square_receipt_url: receiptUrl,
      })
      .select('id')
      .single();

    if (donationErr || !donationRow) {
      console.error('[ticket-checkout] donation row failed after charge', donationErr, {
        paymentId,
        orderToken,
        donationCents,
      });
    } else {
      donationId = donationRow.id;
      // Receipt + tribute + LGL, on the same waitUntil footing as ticket
      // delivery. One acknowledgment for the gift, separate from the ticket
      // email: a contribution receipt is a tax document and has to stand alone.
      settleDonation(admin, donationRow.id);
    }
  }

  // -------------------------------------------------------------------------
  // Deliver — fire-and-forget, never able to fail a paid purchase
  // -------------------------------------------------------------------------
  // Called in-process, not by POSTing to send-ticket-confirmation. That HTTP
  // hop forwarded the service-role key as a bearer alongside the anon key in
  // `apikey`, and once Supabase rotated the injected keys to the
  // sb_publishable_/sb_secret_ format the gateway began refusing the pair
  // outright: 401 "Conflicting API keys". The request never reached the
  // sibling function, and since the dispatch is fire-and-forget nothing
  // surfaced -- the purchase succeeded, the card was charged, and no ticket
  // was ever sent. In-process has no gateway and no credential to forward.
  const delivery = deliverConfirmation(admin, orderToken, {
    email: contact.email || undefined,
    phone: contact.phone || undefined,
    name: contact.name || undefined,
    accountCreated,
    // Passed as well as stored. The stored value is what a later resend reads;
    // this is the live answer for the send happening now, and it saves
    // deliverConfirmation a re-read of a row it is about to write to anyway.
    smsConsent: body.sms_consent === true,
  }).catch((e) => console.error('[ticket-checkout] confirmation dispatch failed', e));

  // waitUntil keeps the send alive past this response; a bare `void fetch` can
  // be killed when the isolate is torn down.
  // @ts-ignore — EdgeRuntime exists only in the Supabase edge runtime.
  if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
    // @ts-ignore
    EdgeRuntime.waitUntil(delivery);
  }

  syncMailchimp(contact, order, created, showingId);

  return json({
    success: true,
    order_token: orderToken,
    user_id: userId,
    tickets: created,
    ticket_count: created.length,
    payment_method: 'card',
    // What the card was charged: tickets + their tax + the untaxed gift.
    amount_cents: chargeCents,
    subtotal: order.subtotal,
    tax: order.tax,
    processing_fee: order.processingFee,
    // The ticket side of the order, unchanged by the gift.
    total: order.grandTotal,
    donation_cents: donationCents,
    donation_id: donationId,
    receipt_url: receiptUrl,
    square_payment_id: paymentId,
  });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normaliseKey(raw: unknown): string {
  const key = typeof raw === 'string' ? raw.trim() : '';
  // Square caps idempotency keys at 45 characters.
  return key.length >= 8 && key.length <= 45 ? key : crypto.randomUUID();
}

/**
 * The order this key already created, if the buyer is retrying.
 *
 * Looked up by key first — an indexed read that finds nothing for every request
 * that is not a retry — and only then matched to the caller. A guest proves
 * ownership with the contact they typed, resolved the same way the original
 * attempt resolved it; that lookup runs only when a confirmed order with this
 * key actually exists, so a stream of fresh keys never pays for it.
 */
async function findExistingOrder(
  admin: any,
  idempotencyKey: string,
  signedInId: string | null,
  contact: BuyerContact,
) {
  const { data } = await admin
    .from('tickets')
    .select('id, qr_code, price, total_price, seat_id, tier_id, order_token, status, user_id, square_payment_id, square_receipt_url')
    .eq('checkout_idempotency_key', idempotencyKey)
    .eq('status', 'confirmed');

  const found = data || [];
  if (found.length === 0) return null;

  const ownerId: string | null = found[0].user_id ?? null;
  if (!ownerId) return null;
  const callerId = signedInId ?? (await findUserByContact(admin, contact.email, contact.phone));
  if (callerId !== ownerId) return null;

  const rows = found
    .filter((t: any) => t.user_id === ownerId)
    .map(({ user_id: _owner, ...t }: any) => t);

  return {
    success: true,
    replayed: true,
    order_token: rows[0].order_token,
    user_id: ownerId,
    tickets: rows,
    ticket_count: rows.length,
    receipt_url: rows[0].square_receipt_url ?? null,
    square_payment_id: rows[0].square_payment_id ?? null,
  };
}

/**
 * Purchase history to Mailchimp's store. Fire-and-forget by design: a
 * Mailchimp outage must never affect a completed purchase.
 *
 * Not a newsletter signup. That happens in the browser, and only when the buyer
 * ticks the box (Showing.tsx); a call from here used to subscribe every buyer
 * regardless, and never arrived because it sent no Authorization header.
 * Removed 2026-10-07. The store sync below is dormant until
 * mailchimp-bootstrap has been run for this project.
 */
function syncMailchimp(
  contact: BuyerContact,
  order: { productionTitle: string; productionCategory: string; subtotal: number },
  tickets: any[],
  showingId: string,
) {
  if (!contact.email) return;
  try {
    const [first, ...rest] = contact.name.split(/\s+/);
    void fetch(`${SUPABASE_URL}/functions/v1/mailchimp-ecommerce`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: ANON_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({
        email: contact.email,
        first_name: first ?? '',
        last_name: rest.join(' '),
        order: {
          id: `tickets:${tickets[0].id}`,
          total: tickets.reduce((s: number, t: any) => s + Number(t.total_price || 0), 0),
          // One line per price, not per ticket. mailchimp-ecommerce makes a
          // round trip per line and refuses more than 50 of them, which was
          // harmless while an order could hold four tickets and would have
          // silently dropped a group order of sixty. Apportioned cents mean a
          // handful of distinct prices at most.
          lines: mailchimpLines(tickets, showingId, order),
        },
      }),
    }).catch(() => {});
  } catch (e) {
    console.warn('[ticket-checkout] mailchimp sync threw', e);
  }
}

function mailchimpLines(
  tickets: any[],
  showingId: string,
  order: { productionTitle: string; productionCategory: string },
) {
  const byPrice = new Map<number, { id: string; quantity: number }>();
  for (const t of tickets) {
    const cents = Math.round(Number(t.total_price || 0) * 100);
    const line = byPrice.get(cents);
    if (line) line.quantity++;
    else byPrice.set(cents, { id: t.id, quantity: 1 });
  }
  return [...byPrice].map(([cents, line]) => ({
    id: line.id,
    product_id: showingId,
    product_title: order.productionTitle,
    quantity: line.quantity,
    price: cents / 100,
    category: order.productionCategory,
  }));
}

