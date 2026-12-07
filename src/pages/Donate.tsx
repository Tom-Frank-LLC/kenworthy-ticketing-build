import { useRef, useState } from 'react';
import { invokeFunction } from '@/lib/functions';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Heart, Loader2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { SquareCardForm, type SquareCardFormHandle } from '@/components/SquareCardForm';
import { CheckoutTurnstile } from '@/components/CheckoutTurnstile';
import { CheckoutError } from '@/components/CheckoutError';
import { useTurnstileGate } from '@/hooks/useTurnstileGate';
import { isRichTextEmpty } from '@/lib/richText';
import { saveDonatePageCopy, useDonatePageCopy, type DonatePageCopy } from '@/lib/donatePage';
import { useCanEditPages, usePageEditing } from '@/lib/pageEdit';
import { EditPageBar } from '@/components/pageEdit/EditPageBar';
import { EditableRichText, EditableText } from '@/components/pageEdit/Editable';
import { DonorAddressFields } from '@/components/DonorAddressFields';
import { EMPTY_DONOR_ADDRESS, donorAddressError, donorAddressPayload, type DonorAddressDraft } from '@/lib/donorAddress';

/**
 * The server's caps (DONATION_TEXT_CAPS in supabase/functions/_shared/
 * donations.ts), mirrored as maxLength so nobody types past one and is refused
 * after pressing Donate. The server is the authority; these only save a trip.
 */
const CAPS = { name: 200, email: 320, phone: 40, message: 1000 } as const;

const TIERS = [50, 100, 250, 500];

export default function Donate() {
  // The SDK lifecycle used to be inlined here; it now lives in SquareCardForm,
  // shared with ticket and film-pass checkout. Behaviour is unchanged except
  // that sandbox vs production comes from the server rather than a hardcoded
  // sandbox URL.
  const cardRef = useRef<SquareCardFormHandle>(null);
  // The words are a database row, edited right here by signed-in staff (the
  // "Edit page" button; lib/pageEdit.ts). Undefined while it loads: the text
  // slots stay empty for that moment rather than flashing built-in wording
  // staff may since have changed.
  const stored = useDonatePageCopy();
  const canEdit = useCanEditPages();
  const edit = usePageEditing<DonatePageCopy>({
    live: stored.copy,
    editable: canEdit && stored.fromDatabase,
    persist: saveDonatePageCopy,
    onSaved: saved => { stored.replace(saved); toast.success('Donate page saved'); },
  });
  const copy = edit.shown;
  const editing = edit.editing;
  // While editing, an empty block still shows (as an empty editor) so it can
  // be filled back in; otherwise it hides its section.
  const showBlock = (html: string | undefined) => editing || (html !== undefined && !isRichTextEmpty(html));
  const [cardReady, setCardReady] = useState(false);

  const [selectedTier, setSelectedTier] = useState<number | null>(50);
  const [customAmount, setCustomAmount] = useState('');
  const amount = selectedTier ?? Number(customAmount || 0);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  // Optional, for the donor record in Little Green Light (BRIEF-donor-address).
  const [address, setAddress] = useState<DonorAddressDraft>(EMPTY_DONOR_ADDRESS);
  const [addressTried, setAddressTried] = useState(false);
  // The donor's own answer, as on the ticket form. Ticked by default; it only
  // ever means "yes" because they left it ticked, and Mailchimp still asks them
  // to confirm by email before they join the list.
  const [newsletter, setNewsletter] = useState(true);

  const [dedicationType, setDedicationType] = useState<'' | 'in_honor' | 'in_memory'>('');
  const [dedicateTo, setDedicateTo] = useState('');
  const [notifyName, setNotifyName] = useState('');
  const [notifyEmail, setNotifyEmail] = useState('');
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  // The bot check. Single-use token, replaced after any attempt that reached
  // the server — see useTurnstileGate.
  const turnstile = useTurnstileGate();
  const [done, setDone] = useState<{ receiptUrl: string | null; amount: number } | null>(null);
  // Why the last attempt stopped, shown by the Donate button until the next
  // try (BRIEF-checkout-error-visibility). A toast alone was gone in seconds,
  // before a donor had read it, and left them guessing whether the gift went
  // through. The toast stays too; this is the copy that does not disappear.
  const [donateError, setDonateError] = useState<string | null>(null);
  const fail = (msg: string) => {
    setDonateError(msg);
    toast.error(msg);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    // A new attempt: drop the last one's banner.
    setDonateError(null);

    if (!amount || amount < 1) {
      fail('Please choose or enter a donation amount.');
      return;
    }
    if (amount > 100000) {
      fail('Please enter an amount of $100,000 or less.');
      return;
    }
    if (!name.trim() || !email.trim()) {
      fail('Your name and email are required for the receipt.');
      return;
    }
    const addressError = donorAddressError(address);
    if (addressError) {
      setAddressTried(true);
      fail(addressError);
      return;
    }
    if (!cardRef.current) {
      fail('Card form is not ready yet — give it a moment.');
      return;
    }
    if (turnstile.waiting) return;

    setSubmitting(true);
    let sent = false;
    try {
      let token: string;
      try {
        token = await cardRef.current.tokenize();
      } catch (err) {
        // Nothing has reached the server yet, so "not charged" is certain here.
        fail(
          err instanceof Error && err.message
            ? err.message
            : 'Please check your card details. Your card was not charged.',
        );
        return;
      }

      // invokeFunction unwraps the server's own sentence for a refusal;
      // supabase-js otherwise reports every 4xx as "non-2xx status code".
      sent = true;
      const data = await invokeFunction<{ success: boolean; receiptUrl: string | null }>(
        'square-donation',
        {
          action: 'create_payment',
          sourceId: token,
          amountCents: Math.round(amount * 100),
          donorName: name.trim(),
          donorEmail: email.trim(),
          donorPhone: phone.trim() || null,
          donorAddress: donorAddressPayload(address),
          dedicationType: dedicationType || null,
          dedicateTo: dedicationType ? dedicateTo.trim() : null,
          notifyName: dedicationType ? notifyName.trim() : null,
          notifyEmail: dedicationType ? notifyEmail.trim() : null,
          message: message.trim() || null,
          turnstile_token: turnstile.token,
        },
      );

      if (!data?.success) {
        fail("We couldn't process your donation. Please check your card details and try again.");
        return;
      }

      setDone({ receiptUrl: data.receiptUrl ?? null, amount });
      // The newsletter, only if they asked. This is the one subscribe path for
      // a gift: square-donation does not add donors to Mailchimp. Anonymous, so
      // Mailchimp sends a confirm-by-email first. Fire-and-forget: marketing
      // must never fail a gift that already went through.
      if (newsletter && email.trim()) {
        try {
          const { subscribeToMailchimp } = await import('@/lib/mailchimp');
          const [first, ...rest] = name.trim().split(/\s+/);
          void subscribeToMailchimp({
            email: email.trim(),
            first_name: first ?? '',
            last_name: rest.join(' '),
            tags: ['donor'],
            source: 'donation',
          });
        } catch { /* noop */ }
      }
    } catch (err) {
      console.error('Donation submit error:', err);
      if (sent) turnstile.refresh();
      // A decline arrives here as the server's own sentence (invokeFunction
      // unwraps it). The fallback does NOT say the card was not charged: a
      // dropped connection after Square took the payment lands here too.
      fail(
        err instanceof Error && err.message
          ? err.message
          : "We couldn't confirm your donation. If no receipt reaches your email, please try again or call the box office.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="container max-w-2xl py-20 text-center">
        <SEO
          title="Thank You — Kenworthy Performing Arts Centre"
          description="Thank you for supporting Kenworthy Performing Arts Centre."
        />
        <CheckCircle2 className="h-16 w-16 text-accent mx-auto mb-6" />
        <p className="text-xs uppercase tracking-[0.3em] text-accent font-display mb-3">
          With Gratitude
        </p>
        <h1 className="font-display text-5xl uppercase tracking-wide text-foreground mb-6">
          Thank You
        </h1>
        <p className="font-serif text-lg text-muted-foreground leading-relaxed mb-2">
          Your gift of <span className="text-foreground font-semibold">${done.amount.toFixed(2)}</span> helps
          keep the lights on at 508 South Main — a century of stories, still being told.
        </p>
        <p className="font-serif italic text-sm text-muted-foreground mb-8">
          A receipt is on its way to {email}.
        </p>
        {done.receiptUrl && (
          <a
            href={done.receiptUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline underline-offset-4 hover:text-primary"
          >
            View your Square receipt
          </a>
        )}
      </div>
    );
  }

  return (
    <div className={`container max-w-5xl py-16 ${canEdit ? 'pb-32' : ''}`}>
      {canEdit && (
        <EditPageBar
          edit={edit}
          available={stored.fromDatabase}
          unavailableReason={
            stored.copy && !stored.fromDatabase
              ? "This page's saved text couldn't be loaded, so it can't be edited right now. Try reloading."
              : undefined
          }
        />
      )}
      <SEO
        title="Donate — Kenworthy Performing Arts Centre"
        description="Support Kenworthy Performing Arts Centre, Moscow Idaho's historic non-profit cinema, with a tax-deductible donation."
      />

      <header className="text-center mb-12">
        {copy && (
          <>
            <EditableText
              editing={editing}
              label="Line above the title"
              value={copy.eyebrow}
              onChange={v => edit.set('eyebrow', v)}
              className="text-xs uppercase tracking-[0.3em] text-accent font-display mb-3"
            />
            <EditableText
              as="h1"
              editing={editing}
              label="Page title"
              value={copy.heading}
              onChange={v => edit.set('heading', v)}
              className="font-display text-5xl md:text-6xl uppercase tracking-wide text-foreground mb-6"
            />
            {/* keepLastWords: the intro is centred, and a two-word last line
                ("the Palouse.") stood alone at phone and tablet widths, which
                text-pretty does not prevent in Chrome. */}
            <EditableRichText
              editing={editing}
              label="Intro"
              value={copy.intro_html}
              onChange={v => edit.set('intro_html', v)}
              keepLastWords
              className="font-serif text-lg text-muted-foreground max-w-4xl mx-auto leading-relaxed [&_p]:text-pretty"
            />
          </>
        )}
      </header>

      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-10">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="border border-accent/20 bg-card/40 p-6 md:p-8 rounded-sm space-y-6"
        >
          <div>
            <h2 className="font-display text-2xl uppercase tracking-wide text-foreground mb-1">
              Make a Donation Today
            </h2>
            <p className="font-serif text-sm text-muted-foreground">One-time gift</p>
          </div>

          {/* Amount.

              The <Label> here pointed at nothing — it was a group heading in a
              control's clothing, which puts a label in the accessibility tree
              with no control attached to it. A fieldset/legend is what that
              actually is. The tier buttons carry aria-pressed for the same
              reason DonationPrompt's already do: without it the chosen amount
              is only ever conveyed by colour. And the custom-amount input had
              nothing but a placeholder, which disappears the moment anyone
              types into it. */}
          <fieldset>
            <legend className="font-display uppercase text-xs tracking-[0.2em] text-accent mb-3 block">
              Amount
            </legend>
            <div className="grid grid-cols-4 gap-2 mb-3">
              {TIERS.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={selectedTier === t}
                  onClick={() => { setSelectedTier(t); setCustomAmount(''); }}
                  className={`h-12 border font-display uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                    selectedTier === t
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-accent/30 text-foreground hover:border-accent'
                  }`}
                >
                  ${t}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="d-custom-amount" className="font-serif text-muted-foreground">
                <span aria-hidden>$</span>
                <span className="sr-only">Custom amount in US dollars</span>
              </Label>
              <Input
                id="d-custom-amount"
                type="number"
                min={1}
                max={100000}
                step="1"
                placeholder="Custom amount"
                value={customAmount}
                onChange={(e) => { setCustomAmount(e.target.value); setSelectedTier(null); }}
                className="bg-background"
                aria-describedby="d-amount-hint"
              />
              <span aria-hidden className="font-serif text-sm text-muted-foreground">USD</span>
            </div>
            <p id="d-amount-hint" className="text-sm text-muted-foreground mt-2 font-serif italic">
              Please enter an amount between $1 and $100,000.
            </p>
          </fieldset>

          {/* Donor info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Label htmlFor="d-name">Full Name</Label>
              <Input id="d-name" required maxLength={CAPS.name} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="d-email">Email (for receipt)</Label>
              <Input id="d-email" type="email" required maxLength={CAPS.email} value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="d-phone">Phone (optional)</Label>
              <Input id="d-phone" type="tel" maxLength={CAPS.phone} value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="sm:col-span-2 flex items-start gap-2 pt-1">
              <Checkbox
                id="d-newsletter"
                checked={newsletter}
                onCheckedChange={(v) => setNewsletter(v === true)}
                className="mt-0.5"
              />
              <Label
                htmlFor="d-newsletter"
                className="text-sm font-normal leading-relaxed text-muted-foreground cursor-pointer"
              >
                Email me about upcoming films, performances, and Kenworthy news.
              </Label>
            </div>
            <div className="sm:col-span-2">
              <DonorAddressFields value={address} onChange={setAddress} showErrors={addressTried} disabled={submitting} />
            </div>
          </div>

          {/* Dedication */}
          <fieldset className="border-t border-accent/20 pt-5">
            <legend className="flex items-center gap-2 mb-3 font-display uppercase text-xs tracking-[0.2em] text-accent">
              <Heart className="h-4 w-4 text-accent" aria-hidden />
              Dedicate this gift (optional)
            </legend>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                { v: '', l: 'No' },
                { v: 'in_honor', l: 'In Honor' },
                { v: 'in_memory', l: 'In Memory' },
              ].map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  aria-pressed={dedicationType === opt.v}
                  onClick={() => setDedicationType(opt.v as typeof dedicationType)}
                  className={`h-10 text-sm border font-display uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                    dedicationType === opt.v
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-accent/30 text-foreground hover:border-accent'
                  }`}
                >
                  {opt.l}
                </button>
              ))}
            </div>
            {dedicationType && (
              <div className="space-y-3">
                <div>
                  <Label htmlFor="d-to">In honor / memory of</Label>
                  <Input id="d-to" maxLength={CAPS.name} value={dedicateTo} onChange={(e) => setDedicateTo(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="d-notify-name">Notify (name)</Label>
                    <Input id="d-notify-name" maxLength={CAPS.name} value={notifyName} onChange={(e) => setNotifyName(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="d-notify-email">Notify (email)</Label>
                    <Input id="d-notify-email" type="email" maxLength={CAPS.email} value={notifyEmail} onChange={(e) => setNotifyEmail(e.target.value)} />
                  </div>
                </div>
                <div>
                  <Label htmlFor="d-message">A short message (optional)</Label>
                  <Textarea
                    id="d-message"
                    rows={2}
                    maxLength={CAPS.message}
                    aria-describedby="d-message-hint"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                  {/* Said before they type, not after they press Donate. The
                      message is emailed from the theatre's own address, so
                      links are refused (see donations.ts for why). */}
                  <p id="d-message-hint" className="text-sm text-muted-foreground mt-1">
                    Sent by email with the notice. Please leave out web and email addresses.
                  </p>
                </div>
              </div>
            )}
          </fieldset>

          {/* Card. A <p>, not a <Label>: Square's card fields live inside
              its own iframe and no label of ours can ever point at them, so a
              <label> here was one more orphan in the accessibility tree. */}
          <div className="border-t border-accent/20 pt-5">
            <p className="font-display uppercase text-xs tracking-[0.2em] text-accent mb-3 block">
              Payment Card
            </p>
            <SquareCardForm ref={cardRef} source="square-donation" onReadyChange={setCardReady} />
          </div>

          <CheckoutTurnstile gate={turnstile} />

          <CheckoutError message={donateError} />

          <Button
            type="submit"
            disabled={submitting || !cardReady || turnstile.waiting}
            className="w-full h-12 text-base font-display uppercase tracking-wider"
          >
            {submitting ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Processing…</>
            ) : turnstile.waitLabel ? (
              turnstile.waitLabel
            ) : (
              <><Heart className="h-4 w-4 mr-2" /> Donate ${amount > 0 ? amount.toFixed(0) : ''}</>
            )}
          </Button>

          <p className="font-serif italic text-sm text-muted-foreground text-center">
            The Kenworthy Performing Arts Centre is a 501(c)(3) non-profit. Tax ID 82-0519693.
          </p>
        </form>

        {/* Other ways to give */}
        <aside className="space-y-8">
          {copy && showBlock(copy.mail_html) && (
            <section>
              <EditableText
                as="h2"
                editing={editing}
                label="Mailing address heading"
                value={copy.mail_heading}
                onChange={v => edit.set('mail_heading', v)}
                className="font-display text-2xl uppercase tracking-wide text-foreground mb-3"
              />
              <EditableRichText
                editing={editing}
                label="Mailing address"
                value={copy.mail_html}
                onChange={v => edit.set('mail_html', v)}
                className="font-serif text-muted-foreground leading-relaxed [&_strong]:text-foreground"
              />
            </section>
          )}

          {copy && showBlock(copy.ways_html) && (
            <section>
              <EditableText
                as="h2"
                editing={editing}
                label="Other ways to give heading"
                value={copy.ways_heading}
                onChange={v => edit.set('ways_heading', v)}
                className="font-display text-2xl uppercase tracking-wide text-foreground mb-3"
              />
              <EditableRichText
                editing={editing}
                label="Other ways to give"
                value={copy.ways_html}
                onChange={v => edit.set('ways_html', v)}
                className="font-serif text-muted-foreground leading-relaxed [&_strong]:text-foreground [&_ul]:text-sm"
              />
            </section>
          )}

          {copy && showBlock(copy.closing_html) && (
            <section className="border-t border-accent/20 pt-6">
              <EditableRichText
                editing={editing}
                label="Closing line"
                value={copy.closing_html}
                onChange={v => edit.set('closing_html', v)}
                className="font-serif italic text-muted-foreground leading-relaxed [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-primary"
              />
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}