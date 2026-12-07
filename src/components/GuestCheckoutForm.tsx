import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FieldError, FormErrorSummary } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { Check, User, Mail, Phone, CreditCard, Loader2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { SquareCardForm, type SquareCardFormHandle } from '@/components/SquareCardForm';
import { COLLECT_PHONE, SMS_DELIVERY_LIVE } from '@/lib/flags';
import { SalesFinalNote } from '@/components/SalesFinalNote';
import { CheckoutError } from '@/components/CheckoutError';
import { CheckoutTurnstile } from '@/components/CheckoutTurnstile';
import type { TurnstileGate } from '@/hooks/useTurnstileGate';
import { DonorAddressFields } from '@/components/DonorAddressFields';
import { EMPTY_DONOR_ADDRESS, donorAddressError, donorAddressPayload, type DonorAddressDraft } from '@/lib/donorAddress';

interface GuestCheckoutFormProps {
  ticketCount: number;
  total: number;
  purchasing: boolean;
  /**
   * The gift attached to this order, in cents. Non-zero makes the email field
   * required — see the contact rule in `validate` below.
   */
  donationCents?: number;
  /**
   * The bot check, owned by the page because the page is what submits — and
   * what has to ask for a fresh token when an attempt fails. Free reservations
   * carry it too: with no card step, they are the cheaper thing to script.
   */
  turnstile: TurnstileGate;
  /**
   * A server-side purchase failure to show, persistently, by the Pay button —
   * a declined charge, a sold-out refusal, a pricing error. The page owns it
   * (it is what calls checkout); the card-field and validation errors above are
   * still this form's own. Null when the last attempt did not fail.
   */
  serverError?: string | null;
  /**
   * Receives the buyer's details plus a single-use Square card token.
   *
   * `newsletter` is the buyer's own answer, not an inference. It used to be
   * unnecessary here: marketing tagging rode on the signed-in buyer's profile,
   * so a guest simply was not tagged. With no patron accounts left, every buyer
   * is a guest, and the only honest way to know whether someone wants email is
   * to ask on this form.
   */
  onPurchase: (
    guestInfo: {
      name: string;
      email: string;
      phone: string;
      newsletter: boolean;
      /**
       * Whether the buyer ticked the SMS box. Distinct from `phone` being
       * non-empty: a number typed and not consented to must never be texted,
       * and the server cannot infer that from the number alone.
       */
      smsConsent: boolean;
      /**
       * The mailing address for the donor record, when a gift is on the order
       * and the buyer ticked the box; otherwise null (BRIEF-donor-address).
       */
      donorAddress: { street: string; city: string; state: string; postalCode: string } | null;
    },
    sourceId: string,
  ) => void;
}

/**
 * Guest checkout — now with the card step it never had.
 *
 * This form used to collect a name and an email and hand back a free ticket:
 * there was no card field anywhere on it, and the note under the button said
 * "Simulated checkout — no real charge", which was accurate. The card input
 * below is Square's own iframe; tokenising is the only thing that leaves it,
 * and the price is recomputed server-side regardless of what this component
 * displays.
 */
export function GuestCheckoutForm({
  ticketCount,
  total,
  purchasing,
  donationCents = 0,
  turnstile,
  serverError,
  onPurchase,
}: GuestCheckoutFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [newsletter, setNewsletter] = useState(true);
  // Unchecked, and it stays unchecked — A2P 10DLC requires SMS consent to be an
  // affirmative act, never a default the buyer has to notice and undo. It is
  // also why nothing on this form is blocked when it is off: a purchase must be
  // completable without agreeing to texts.
  const [smsConsent, setSmsConsent] = useState(false);
  // Offered beside a gift only: an address is never asked for on tickets alone.
  const [donorAddress, setDonorAddress] = useState<DonorAddressDraft>(EMPTY_DONOR_ADDRESS);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // "Email or phone is required" is about both contact fields, so both point at
  // it (and at the rule under them). It used to render as text after the
  // fields with nothing linking it, so a screen reader landing on Email heard
  // "invalid" from nothing and never heard why.
  const contactDescribedBy = [errors.contact ? 'guest-contact-error' : null, 'guest-contact-hint']
    .filter(Boolean)
    .join(' ');
  const [tokenizing, setTokenizing] = useState(false);
  const [cardReady, setCardReady] = useState(false);
  const cardRef = useRef<SquareCardFormHandle>(null);
  // Where focus goes when a submit is refused. Without this the button
  // simply does nothing from the keyboard's point of view: no
  // announcement, no move, no clue which field is at fault.
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [errorSeq, setErrorSeq] = useState(0);

  useEffect(() => {
    if (errorSeq > 0 && Object.keys(errors).length > 0) {
      errorSummaryRef.current?.focus();
    }
  }, [errorSeq, errors]);

  // A gift on the order makes email mandatory whatever the delivery flags say.
  // Tickets can go by text; a donation cannot. Its value to the theatre beyond
  // the money is the Little Green Light constituent record it becomes, and LGL
  // matches constituents on an email address — so a phone-only gift is charged
  // and then permanently un-syncable, which is what happened to a $1 gift on 28
  // Aug 2026. The server refuses it too (bundledDonationEmailError in
  // _shared/pricing.ts); this is here so the buyer is asked before the pay
  // button rather than rejected after it.
  const donationAttached = donationCents > 0;
  const emailRequired = donationAttached || !SMS_DELIVERY_LIVE;

  // The contact rule follows the channels that can actually deliver, which is
  // SMS_DELIVERY_LIVE and deliberately not COLLECT_PHONE. Showing the field is
  // one question; whether a number alone is enough to reach someone is another,
  // and right now the answer is no — the A2P campaign is unregistered, so every
  // text is rejected by the carrier. So the number is collected and email stays
  // mandatory. Both branches stay written down so flipping the flag never means
  // reconstructing the other rule from memory.
  const validate = () => {
    const newErrors: Record<string, string> = {};
    // Name is asked for, never required. It is a courtesy — it puts a person's
    // name on the confirmation and gives the box office something to search —
    // and none of that is worth turning a paying customer away over. The
    // server agrees: ticket-checkout dropped its own name check with this
    // change, so a blank name is a complete order, not a rejected one.
    if (donationAttached && !email.trim()) {
      newErrors.email =
        'An email is required to add a donation — it is where your gift receipt goes.';
    } else if (SMS_DELIVERY_LIVE) {
      // A phone only counts as a contact if it has been consented to. Without
      // the tick we will not text it, so a buyer with no email and no consent
      // has given us nothing we can deliver to — which is the same hole as the
      // one that charged phone-only buyers and sent them nothing in August.
      if (!email.trim() && !smsOptIn) {
        newErrors.contact = phone.trim()
          ? 'Tick the box to have your tickets texted, or add an email'
          : 'Email or phone is required';
      }
    } else if (!email.trim()) {
      newErrors.email = 'Email is required so we can send your tickets';
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      newErrors.email = 'Invalid email format';
    }
    const addressError = donationAttached ? donorAddressError(donorAddress) : null;
    if (addressError) newErrors.address = addressError;
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const isFree = total <= 0;
  // Sent explicitly rather than by accident: the server contract carries the
  // key either way, and with the field hidden this is deliberately ''. Passed
  // through as typed — `toE164` in _shared/notify.ts is what normalises it for
  // Twilio, and pre-mangling it here would only give that one less to work with.
  const contactPhone = COLLECT_PHONE ? phone.trim() : '';
  // Consent is only meaningful about a number we actually have.
  const smsOptIn = COLLECT_PHONE && smsConsent && contactPhone.length > 0;

  const addressToSend = donationAttached ? donorAddressPayload(donorAddress) : null;

  const handleSubmit = async () => {
    // The button is disabled while this holds; Enter in a field is the other way in.
    if (turnstile.waiting) return;
    if (!validate()) {
      // Bumped even when the same field fails twice, so a repeat submit
      // still moves focus to the summary rather than silently doing
      // nothing.
      setErrorSeq(n => n + 1);
      return;
    }
    // Free ($0) showing — no card step. The server skips Square for $0 orders,
    // so there is no token to collect; hand back an empty source.
    if (isFree) {
      onPurchase(
        { name: name.trim(), email: email.trim(), phone: contactPhone, newsletter, smsConsent: smsOptIn, donorAddress: addressToSend },
        '',
      );
      return;
    }
    if (!cardRef.current) {
      // Never fail silently here. This guard was a bare `return`, and when the
      // card form's ref was left unwired the button did nothing at all — no
      // error, no spinner, no clue.
      setErrors({ card: 'The card form is not ready yet. Give it a moment, or reload the page.' });
      return;
    }

    setTokenizing(true);
    try {
      const sourceId = await cardRef.current.tokenize();
      onPurchase(
      { name: name.trim(), email: email.trim(), phone: contactPhone, newsletter, smsConsent: smsOptIn, donorAddress: addressToSend },
      sourceId,
    );
    } catch (err) {
      setErrors({ card: err instanceof Error ? err.message : 'Please check your card details.' });
    } finally {
      setTokenizing(false);
    }
  };

  const busy = purchasing || tokenizing;

  return (
    // A real <form>, so Enter submits from any field. It used to be a
    // <div> with an onClick button, which meant the only way to buy a
    // ticket from the keyboard was to tab all the way to the button.
    <form
      className="space-y-3"
      noValidate
      onSubmit={e => {
        e.preventDefault();
        handleSubmit();
      }}
    >
      <FormErrorSummary ref={errorSummaryRef} errors={errors} title="Check these before paying" />
      <div className="border-t border-border pt-3">
        <p className="text-sm font-medium mb-3 flex items-center gap-1">
          <User className="h-4 w-4" /> Your Info
        </p>
        <div className="space-y-2">
          <div>
            <Label htmlFor="guest-name" className="text-sm">Name</Label>
            <Input
              id="guest-name"
              placeholder="Your name"
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={100}
              aria-describedby={errors.name ? 'guest-name-error' : undefined}
              aria-invalid={errors.name ? true : undefined}
            />
            {errors.name && (
              <FieldError id="guest-name-error" className="mt-1">{errors.name}</FieldError>
            )}
          </div>
          <div>
            <Label htmlFor="guest-email" className="text-sm flex items-center gap-1">
              <Mail className="h-3 w-3" /> Email{emailRequired ? ' *' : ''}
            </Label>
            <Input
              id="guest-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              maxLength={255}
              autoComplete="email"
              aria-required={emailRequired ? true : undefined}
              aria-describedby={
                [errors.email ? 'guest-email-error' : null, contactDescribedBy]
                  .filter(Boolean)
                  .join(' ')
              }
              aria-invalid={errors.email || errors.contact ? true : undefined}
            />
            {errors.email && (
              <FieldError id="guest-email-error" className="mt-1">{errors.email}</FieldError>
            )}
          </div>
          {/* The phone field and its consent box are the opt-in an A2P 10DLC
              campaign is reviewed on, which is why they are live before the
              texts are. Both stay attached to the input rather than living in
              the footer. STOP and HELP are answered by the Twilio Messaging
              Service's Advanced Opt-Out, not by anything in this repo — there
              is no inbound webhook here, so never disclose a keyword the
              service is not configured to handle. */}
          {COLLECT_PHONE && (
            <div>
              <Label htmlFor="guest-phone" className="text-sm flex items-center gap-1">
                <Phone className="h-3 w-3" /> Phone
              </Label>
              <Input
                id="guest-phone"
                type="tel"
                placeholder="(208) 555-1234"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                maxLength={20}
                aria-describedby={contactDescribedBy}
                // A phone only counts as a contact once texts are live; before
                // then the error is "email is required" and the phone is not
                // what is wrong.
                aria-invalid={errors.contact && SMS_DELIVERY_LIVE ? true : undefined}
              />
              {/* The A2P 10DLC disclosure block. Twilio's campaign review
                  rejects an opt-in that is missing any of four things, so all
                  four are here and stay here: what we send, how often, that
                  rates apply, and how to stop. Unchecked by default and
                  optional — the buyer can complete this purchase without it,
                  which is the third thing the review checks for. */}
              {/* htmlFor, not a wrapping <label>. Radix renders the checkbox
                  as <button role="checkbox">, and a wrapper is not a reliable
                  way to name one. */}
              <div className="flex items-start gap-2 mt-2">
                <Checkbox
                  id="guest-sms-consent"
                  checked={smsConsent}
                  onCheckedChange={v => setSmsConsent(v === true)}
                  className="mt-0.5"
                />
                <Label
                  htmlFor="guest-sms-consent"
                  className="text-sm font-normal leading-relaxed text-muted-foreground cursor-pointer"
                >
                  Text me my tickets. I agree to receive ticket confirmations and updates about
                  this order by text message from Kenworthy Performing Arts Centre at the
                  number above. Message frequency varies &mdash; usually one message per order.
                  Msg &amp; data rates may apply. Reply STOP to cancel, HELP for help. Optional
                  &mdash; your tickets come by email either way.
                </Label>
              </div>
            </div>
          )}
          {errors.contact && (
            <FieldError id="guest-contact-error" className="mt-1">{errors.contact}</FieldError>
          )}
          {/* Referenced by aria-describedby on both contact fields, so the
              rule is read out on arrival rather than sitting below as text
              nobody navigating by field ever reaches. */}
          <p id="guest-contact-hint" className="text-sm text-muted-foreground">
            {donationAttached
              ? 'Enter your email so we can send your tickets and the receipt for your gift.'
              : SMS_DELIVERY_LIVE
                ? 'Provide email or phone so we can send your tickets and QR codes.'
                : 'Enter your email so we can send your tickets and QR codes.'}
          </p>
          {/* The one place a ticket buyer can opt into email. The signup form
              used to carry this and fed Mailchimp off the new account; there is
              no signup form now, so the ask lives on the form everyone fills
              in. Ticked by default, and it only ever means "yes" because they
              left it ticked — never because they bought something. */}
          <div className="flex items-start gap-2 pt-1">
            <Checkbox
              id="guest-newsletter"
              checked={newsletter}
              onCheckedChange={v => setNewsletter(v === true)}
              className="mt-0.5"
            />
            <Label
              htmlFor="guest-newsletter"
              className="text-sm font-normal leading-relaxed text-muted-foreground cursor-pointer"
            >
              Email me about upcoming films, performances, and Kenworthy news.
            </Label>
          </div>
          {donationAttached && (
            <div className="pt-1">
              <DonorAddressFields
                value={donorAddress}
                onChange={setDonorAddress}
                showErrors={Boolean(errors.address)}
                disabled={busy}
              />
            </div>
          )}
        </div>
      </div>

      {!isFree && (
        <div className="border-t border-border pt-3">
          <p className="text-sm font-medium mb-3 flex items-center gap-1">
            <CreditCard className="h-4 w-4" /> Payment
          </p>
          <SquareCardForm ref={cardRef} source="ticket-checkout" onReadyChange={setCardReady} />
          {errors.card && <FieldError className="mt-1">{errors.card}</FieldError>}
        </div>
      )}

      <CheckoutTurnstile gate={turnstile} />

      {/* The server's refusal — a declined card, a sold-out race, a pricing
          error. Persistent and high-contrast, right where the buyer is looking
          when they press Pay, rather than a toast that vanishes before it can
          be read. */}
      <CheckoutError message={serverError} />

      <Button
        type="submit"
        className="w-full"
        size="lg"
        disabled={busy || (!isFree && !cardReady) || turnstile.waiting}
      >
        {busy ? (
          <><Loader2 className="h-4 w-4 mr-1 animate-spin" /> Processing…</>
        ) : turnstile.waitLabel ? (
          turnstile.waitLabel
        ) : isFree ? (
          <><Check className="h-4 w-4 mr-1" /> Reserve {ticketCount} Ticket(s)</>
        ) : (
          <><Check className="h-4 w-4 mr-1" /> Pay ${total.toFixed(2)} — {ticketCount} Ticket(s)</>
        )}
      </Button>
      {!isFree && (
        <>
          <p className="text-sm text-muted-foreground text-center">
            Payments are processed securely by Square. Your card details never reach our servers.
          </p>
          <SalesFinalNote />
        </>
      )}
    </form>
  );
}
