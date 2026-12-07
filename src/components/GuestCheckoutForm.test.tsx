import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render as rtlRender, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { GuestCheckoutForm } from './GuestCheckoutForm';
import type { TurnstileGate } from '@/hooks/useTurnstileGate';
import { COLLECT_PHONE, SMS_DELIVERY_LIVE } from '@/lib/flags';

/**
 * Guards the wiring between the checkout button and Square's card form.
 *
 * This exists because of a bug that every other check missed: `<SquareCardForm>`
 * was rendered without `ref={cardRef}`, so `cardRef.current` stayed null and the
 * submit handler hit a bare `return`. Clicking Pay did *nothing* — no request,
 * no error, no spinner. TypeScript could not catch it (`ref` is optional on a
 * forwardRef component) and the edge-function tests could not either, because
 * the browser never got as far as calling one.
 *
 * So the assertion here is deliberately end-of-the-chain: a filled-in form plus
 * a click must produce a token handed to onPurchase. Anything that breaks the
 * ref, the handle, or the tokenize call fails this test.
 */

const tokenizeCard = vi.fn();

// The form links to the ticket policy (SalesFinalNote), and a <Link> needs a
// router above it.
const render = (ui: ReactElement) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

vi.mock('@/lib/square', () => ({
  fetchSquareConfig: vi.fn().mockResolvedValue({
    applicationId: 'sandbox-sq0idb-test',
    locationId: 'LOC_TEST',
    environment: 'sandbox' as const,
  }),
  loadSquareSdk: vi.fn().mockResolvedValue(undefined),
  mountSquareCard: vi.fn().mockResolvedValue({
    attach: vi.fn().mockResolvedValue(undefined),
    tokenize: vi.fn(),
    destroy: vi.fn().mockResolvedValue(undefined),
  }),
  tokenizeCard: (...args: unknown[]) => tokenizeCard(...args),
  SANDBOX_CARD_HINT: 'Test mode — use card 4111 1111 1111 1111.',
}));

// Exact labels, not /Email/i — the marketing opt-in below the contact fields is
// also labelled "Email me about…", and a loose match now finds both. The
// optional " *" is there because COLLECT_PHONE decides whether email is
// required, and the label says so; the anchor still excludes the opt-in.
const emailField = () => screen.getByLabelText(/^Email( \*)?$/);

function fillContactDetails() {
  fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Tom Staging' } });
  fireEvent.change(emailField(), { target: { value: 'tom@example.com' } });
}

const optIn = () => screen.getByRole('checkbox', { name: /Email me about/i });

/**
 * A bot-check gate with nothing to wait for — what the page hands the form
 * when no site key is configured, which is the case under vitest.
 */
const gate = (over: Partial<TurnstileGate> = {}): TurnstileGate => ({
  token: null,
  waiting: false,
  waitLabel: null,
  refresh: vi.fn(),
  widgetKey: 0,
  onToken: vi.fn(),
  onInteractive: vi.fn(),
  ...over,
});

describe('GuestCheckoutForm', () => {
  beforeEach(() => {
    tokenizeCard.mockReset();
    tokenizeCard.mockResolvedValue('cnon:card-nonce-ok');
  });

  it('tokenises the card and hands the token to the purchase handler', async () => {
    const onPurchase = vi.fn();
    render(
      <GuestCheckoutForm turnstile={gate()} ticketCount={2} total={16.96} purchasing={false} onPurchase={onPurchase} />,
    );

    const payButton = await screen.findByRole('button', { name: /Pay \$16\.96/ });
    // The card form reports ready through onReadyChange; until then, no paying.
    await waitFor(() => expect(payButton).toBeEnabled());

    fillContactDetails();
    fireEvent.click(payButton);

    await waitFor(() =>
      expect(onPurchase).toHaveBeenCalledWith(
        {
          name: 'Tom Staging',
          email: 'tom@example.com',
          phone: '',
          newsletter: true,
          smsConsent: false,
          // No gift on the order, so no address is asked for or sent.
          donorAddress: null,
        },
        'cnon:card-nonce-ok',
      ),
    );
  });

  /**
   * The opt-in is the only consent signal there is.
   *
   * With patron accounts off, nobody signs in to buy a ticket, so the old
   * `profiles.marketing_opt_in` check that gated Mailchimp never fires. This
   * checkbox replaced it — which means an unticked box has to actually travel,
   * or buying a ticket silently becomes subscribing to a mailing list.
   */
  it('carries a cleared opt-in through to the purchase handler', async () => {
    const onPurchase = vi.fn();
    render(
      <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={onPurchase} />,
    );

    const payButton = await screen.findByRole('button', { name: /Pay \$8\.48/ });
    await waitFor(() => expect(payButton).toBeEnabled());

    fillContactDetails();
    fireEvent.click(optIn());
    fireEvent.click(payButton);

    await waitFor(() =>
      expect(onPurchase).toHaveBeenCalledWith(
        expect.objectContaining({ newsletter: false }),
        'cnon:card-nonce-ok',
      ),
    );
  });

  it('shows the decline reason instead of failing silently', async () => {
    tokenizeCard.mockRejectedValue(new Error('Card expiration date is invalid'));
    const onPurchase = vi.fn();
    render(
      <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={onPurchase} />,
    );

    const payButton = await screen.findByRole('button', { name: /Pay \$8\.48/ });
    await waitFor(() => expect(payButton).toBeEnabled());

    fillContactDetails();
    fireEvent.click(payButton);

    // Twice on purpose: once beside the card field for whoever is looking
    // at it, and once in the role="alert" summary at the top of the form,
    // which is the only copy a screen reader is told about. Assert the
    // announced one — that is the half that used to be missing entirely.
    const declineSummary = await screen.findByRole('alert');
    expect(within(declineSummary).getByText(/Card expiration date is invalid/)).toBeInTheDocument();
    expect(screen.getAllByText(/Card expiration date is invalid/)).toHaveLength(2);
    expect(onPurchase).not.toHaveBeenCalled();
  });

  it('will not submit without a way to reach the buyer', async () => {
    const onPurchase = vi.fn();
    render(
      <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={onPurchase} />,
    );

    const payButton = await screen.findByRole('button', { name: /Pay/ });
    await waitFor(() => expect(payButton).toBeEnabled());

    fireEvent.click(payButton);

    // A contact is the only hard requirement. Which contact counts depends on
    // SMS_DELIVERY_LIVE, so match either message rather than pinning this test
    // to whichever side of the flag we happen to be on.
    // Announced, not merely rendered: the message goes in the role="alert"
    // summary as well as beside the field, and the summary takes focus so a
    // refused submit is not silence.
    const contactSummary = await screen.findByRole('alert');
    expect(within(contactSummary).getByText(/is required/)).toBeInTheDocument();
    expect(contactSummary).toHaveFocus();
    expect(tokenizeCard).not.toHaveBeenCalled();
    expect(onPurchase).not.toHaveBeenCalled();

    // And reachable from the field itself: someone tabbing back to Email hears
    // why it is invalid, not just that it is.
    const email = emailField();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription(/is required/);
    if (COLLECT_PHONE) {
      expect(screen.getByLabelText('Phone')).toHaveAccessibleDescription(/is required/);
    }
  });

  /**
   * A name is a courtesy, and a courtesy is not worth a lost sale.
   *
   * It used to be required on the form and again in ticket-checkout, so a
   * buyer who skipped it was rejected twice over something delivery never
   * depended on. Everything downstream falls back: buyers.ts names the account
   * after whatever contact we do have, and the confirmation drops the greeting
   * rather than addressing nobody.
   */
  it('takes a purchase with no name at all', async () => {
    const onPurchase = vi.fn();
    render(
      <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={onPurchase} />,
    );

    const payButton = await screen.findByRole('button', { name: /Pay/ });
    await waitFor(() => expect(payButton).toBeEnabled());

    fireEvent.change(emailField(), { target: { value: 'tom@example.com' } });
    fireEvent.click(payButton);

    await waitFor(() => expect(onPurchase).toHaveBeenCalled());
    expect(onPurchase.mock.calls[0][0].name).toBe('');
  });

  /**
   * Two flags, deliberately, and these blocks are keyed on them separately.
   *
   * COLLECT_PHONE decides whether the field is on the form. SMS_DELIVERY_LIVE
   * decides whether a phone number alone is a contact we can reach — and those
   * are true at different times. The field and its disclosure are live now so
   * an A2P 10DLC reviewer can see the opt-in; the texts are not, because the
   * campaign is unregistered and carriers reject every send. Conflating the two
   * is what charged phone-only buyers and sent them nothing in August.
   */
  describe.skipIf(COLLECT_PHONE)('with the phone field hidden', () => {
    it('does not ask for a phone number it is not collecting', async () => {
      render(
        <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={vi.fn()} />,
      );

      await screen.findByRole('button', { name: /Pay/ });
      expect(screen.queryByLabelText(/phone/i)).not.toBeInTheDocument();
    });
  });

  describe.skipIf(!COLLECT_PHONE)('with the phone field shown', () => {
    it('asks for a phone number and discloses what texting it means', async () => {
      render(
        <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={vi.fn()} />,
      );

      await screen.findByRole('button', { name: /Pay/ });
      expect(screen.getByLabelText(/^Phone$/)).toBeInTheDocument();

      // All four disclosures A2P 10DLC review checks for, in one place. The
      // first submission was rejected for missing frequency and HELP, so these
      // are assertions rather than a comment asking someone to remember.
      const consent = screen.getByRole('checkbox', { name: /Text me my tickets/i });
      // Asserted against the checkbox's *accessible name* rather than a
      // wrapping <label> element. The disclosure sits in a sibling <Label
      // htmlFor> now, because Radix renders the checkbox as a <button> and a
      // wrapper is not a reliable way to name one. Reading the accname is also
      // the stronger assertion: it is what a screen reader is told, which is
      // what A2P review is really about.
      const disclosure = consent.getAttribute('aria-labelledby')
        ? document.getElementById(consent.getAttribute('aria-labelledby')!)
        : document.querySelector(`label[for="${consent.id}"]`);
      expect(disclosure).toHaveTextContent(/ticket confirmations and updates/i);
      expect(disclosure).toHaveTextContent(/Message frequency varies/i);
      expect(disclosure).toHaveTextContent(/Msg & data rates may apply/i);
      expect(disclosure).toHaveTextContent(/Reply STOP to cancel, HELP for help/i);
    });

    it('leaves SMS consent unticked, and lets the purchase go through without it', async () => {
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={onPurchase} />,
      );

      const payButton = await screen.findByRole('button', { name: /Pay/ });
      await waitFor(() => expect(payButton).toBeEnabled());

      // Unchecked by default is the requirement, not a preference: consent has
      // to be an affirmative act, never a default the buyer has to undo.
      expect(screen.getByRole('checkbox', { name: /Text me my tickets/i })).not.toBeChecked();

      fillContactDetails();
      fireEvent.click(payButton);

      await waitFor(() => expect(onPurchase).toHaveBeenCalled());
      expect(onPurchase.mock.calls[0][0].smsConsent).toBe(false);
    });

    it('reports consent only when the box is ticked and a number was given', async () => {
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={onPurchase} />,
      );

      const payButton = await screen.findByRole('button', { name: /Pay/ });
      await waitFor(() => expect(payButton).toBeEnabled());

      fillContactDetails();
      // Ticked with the number still blank — there is nothing to consent to,
      // and reporting consent for no number would put an empty opt-in on record.
      fireEvent.click(screen.getByRole('checkbox', { name: /Text me my tickets/i }));
      fireEvent.click(payButton);
      await waitFor(() => expect(onPurchase).toHaveBeenCalled());
      expect(onPurchase.mock.calls[0][0].smsConsent).toBe(false);

      onPurchase.mockClear();
      fireEvent.change(screen.getByLabelText(/^Phone$/), { target: { value: '(208) 892-9752' } });
      fireEvent.click(payButton);
      await waitFor(() => expect(onPurchase).toHaveBeenCalled());
      expect(onPurchase.mock.calls[0][0].smsConsent).toBe(true);
      expect(onPurchase.mock.calls[0][0].phone).toBe('(208) 892-9752');
    });
  });

  /**
   * The rule that stops a buyer paying for tickets that cannot reach them.
   *
   * The old "email or phone" was honest only while SMS worked. With delivery
   * off, a buyer who typed only a number was charged and sent nothing at all —
   * no email, and a text the carrier refused — with no error anywhere to
   * notice. This is what keeps the lenient rule from creeping back before the
   * SMS side is real, and it holds whether or not the field is on screen.
   */
  describe.skipIf(SMS_DELIVERY_LIVE)('while SMS cannot deliver', () => {
    it('refuses a purchase with no email, rather than taking money and sending nothing', async () => {
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={onPurchase} />,
      );

      const payButton = await screen.findByRole('button', { name: /Pay/ });
      await waitFor(() => expect(payButton).toBeEnabled());

      fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Tom Staging' } });
      fireEvent.click(payButton);

      expect(await screen.findByText(/Email is required so we can send your tickets/))
        .toBeInTheDocument();
      expect(tokenizeCard).not.toHaveBeenCalled();
      expect(onPurchase).not.toHaveBeenCalled();
    });
  });

  /**
   * The other side of the same rule, so flipping SMS_DELIVERY_LIVE is covered
   * before it happens rather than discovered afterwards. The number reaches the
   * purchase handler exactly as typed: `toE164` on the server is what
   * normalises it, and trimming or reformatting it here would be doing that job
   * twice, differently.
   */
  describe.skipIf(!SMS_DELIVERY_LIVE)('once SMS can deliver', () => {
    it('takes a phone-only purchase and passes the number through as typed', async () => {
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm turnstile={gate()} ticketCount={1} total={8.48} purchasing={false} onPurchase={onPurchase} />,
      );

      const payButton = await screen.findByRole('button', { name: /Pay/ });
      await waitFor(() => expect(payButton).toBeEnabled());

      fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Tom Staging' } });
      fireEvent.change(screen.getByLabelText(/^Phone$/), { target: { value: '(208) 892-9752' } });
      fireEvent.click(screen.getByRole('checkbox', { name: /Text me my tickets/i }));
      fireEvent.click(payButton);

      await waitFor(() =>
        expect(onPurchase).toHaveBeenCalledWith(
          {
            name: 'Tom Staging',
            email: '',
            phone: '(208) 892-9752',
            newsletter: true,
            smsConsent: true,
            donorAddress: null,
          },
          'cnon:card-nonce-ok',
        ),
      );
    });
  });

  /**
   * A gift on the order makes email mandatory, whatever the delivery flags say.
   *
   * Tickets can go by text. A donation cannot: what it becomes beyond the money
   * is a constituent record in Little Green Light, and LGL matches donors by
   * email address — so `_shared/lgl.ts` declines an emailless gift by design,
   * every time, forever. A phone-only gift is charged, banked and then stuck,
   * which is what happened to a $1 gift on 28 Aug 2026.
   *
   * These are keyed on no flag on purpose. The rule holds on both sides of
   * SMS_DELIVERY_LIVE, which is the point of it: it is not a delivery
   * question, so it must not move when the delivery answer does.
   */
  describe('with a donation attached', () => {
    it('refuses to submit without an email, whatever else the buyer gave', async () => {
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm
          turnstile={gate()}
          ticketCount={1}
          total={9.48}
          purchasing={false}
          donationCents={100}
          onPurchase={onPurchase}
        />,
      );

      const payButton = await screen.findByRole('button', { name: /Pay/ });
      await waitFor(() => expect(payButton).toBeEnabled());

      fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Sheri' } });
      if (COLLECT_PHONE) {
        fireEvent.change(screen.getByLabelText(/^Phone$/), { target: { value: '(208) 892-9752' } });
        fireEvent.click(screen.getByRole('checkbox', { name: /Text me my tickets/i }));
      }
      fireEvent.click(payButton);

      // A phone number and SMS consent buy a ticket. They do not buy a gift.
      const donationSummary = await screen.findByRole('alert');
      expect(within(donationSummary).getByText(/required to add a donation/i)).toBeInTheDocument();
      expect(tokenizeCard).not.toHaveBeenCalled();
      expect(onPurchase).not.toHaveBeenCalled();
    });

    it('marks the email field required and says why', async () => {
      render(
        <GuestCheckoutForm
          turnstile={gate()}
          ticketCount={1}
          total={9.48}
          purchasing={false}
          donationCents={100}
          onPurchase={vi.fn()}
        />,
      );

      await screen.findByRole('button', { name: /Pay/ });
      expect(screen.getByLabelText(/^Email \*$/)).toBeInTheDocument();
      expect(screen.getByText(/receipt for your gift/i)).toBeInTheDocument();
    });

    it('goes through once an email is given', async () => {
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm
          turnstile={gate()}
          ticketCount={1}
          total={9.48}
          purchasing={false}
          donationCents={100}
          onPurchase={onPurchase}
        />,
      );

      const payButton = await screen.findByRole('button', { name: /Pay/ });
      await waitFor(() => expect(payButton).toBeEnabled());

      fireEvent.change(emailField(), { target: { value: 'sheri@example.com' } });
      // The address box opens ticked beside a gift; this donor declines it.
      fireEvent.click(screen.getByRole('checkbox', { name: /Add my mailing address to my donor record/ }));
      fireEvent.click(payButton);

      await waitFor(() =>
        expect(onPurchase).toHaveBeenCalledWith(
          expect.objectContaining({ email: 'sheri@example.com', donorAddress: null }),
          'cnon:card-nonce-ok',
        ),
      );
    });

    // BRIEF-donor-address: staff need more than a name to merge a gift into
    // the donor Little Green Light already knows. Ticked by default beside a
    // gift (Tom, 7 Dec 2026).
    it('offers the mailing address ticked beside a gift, and sends it only when whole', async () => {
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm
          turnstile={gate()}
          ticketCount={1}
          total={9.48}
          purchasing={false}
          donationCents={100}
          onPurchase={onPurchase}
        />,
      );
      const payButton = await screen.findByRole('button', { name: /Pay/ });
      await waitFor(() => expect(payButton).toBeEnabled());
      fireEvent.change(emailField(), { target: { value: 'sheri@example.com' } });

      // Ticked from the start, fields showing.
      expect(screen.getByRole('checkbox', { name: /Add my mailing address to my donor record/ })).toBeChecked();

      // Ticked and half filled: refused before the card, naming what is missing.
      fireEvent.change(screen.getByLabelText(/Street address/), { target: { value: '508 S Main St' } });
      fireEvent.click(payButton);
      const summary = await screen.findByRole('alert');
      expect(within(summary).getByText(/Please add your city, state, ZIP code/)).toBeInTheDocument();
      expect(onPurchase).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText(/^City/), { target: { value: 'Moscow' } });
      fireEvent.change(screen.getByLabelText(/^State/), { target: { value: 'ID' } });
      fireEvent.change(screen.getByLabelText(/^ZIP code/), { target: { value: '83843' } });
      fireEvent.click(payButton);
      await waitFor(() =>
        expect(onPurchase).toHaveBeenCalledWith(
          expect.objectContaining({
            donorAddress: { street: '508 S Main St', city: 'Moscow', state: 'ID', postalCode: '83843' },
          }),
          'cnon:card-nonce-ok',
        ),
      );
    });

    it('leaves the ticket-only rule alone', async () => {
      // The same form with no gift on it must behave exactly as before, or the
      // fix for donations has quietly ended SMS-only ticketing.
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm
          turnstile={gate()}
          ticketCount={1}
          total={8.48}
          purchasing={false}
          donationCents={0}
          onPurchase={onPurchase}
        />,
      );

      const payButton = await screen.findByRole('button', { name: /Pay/ });
      await waitFor(() => expect(payButton).toBeEnabled());
      expect(screen.getByLabelText(SMS_DELIVERY_LIVE ? /^Email$/ : /^Email \*$/)).toBeInTheDocument();
    });
  });

  describe('the bot check', () => {
    it('holds the submit while the check is unsolved, and says it is checking', async () => {
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm
          turnstile={gate({ waiting: true, waitLabel: 'Checking your browser…' })}
          ticketCount={2}
          total={0}
          purchasing={false}
          onPurchase={onPurchase}
        />,
      );
      fillContactDetails();
      const button = screen.getByRole('button', { name: 'Checking your browser…' });
      expect(button).toBeDisabled();
      // Enter in a field is the other way to submit; it must not get through either.
      fireEvent.submit(button.closest('form')!);
      expect(onPurchase).not.toHaveBeenCalled();
    });

    it('tells the buyer to tick the box when the check wants a click (#278)', () => {
      render(
        <GuestCheckoutForm
          turnstile={gate({ waiting: true, waitLabel: 'Tick the box above to continue' })}
          ticketCount={1}
          total={0}
          purchasing={false}
          onPurchase={vi.fn()}
        />,
      );
      expect(screen.getByRole('button', { name: 'Tick the box above to continue' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: /Checking your browser/ })).toBeNull();
    });

    it('a free reservation is gated too — it has no card step to slow a script', async () => {
      const onPurchase = vi.fn();
      render(
        <GuestCheckoutForm
          turnstile={gate({ token: 'tok', waiting: false })}
          ticketCount={2}
          total={0}
          purchasing={false}
          onPurchase={onPurchase}
        />,
      );
      fillContactDetails();
      fireEvent.click(screen.getByRole('button', { name: /Reserve 2/ }));
      await waitFor(() => expect(onPurchase).toHaveBeenCalled());
    });
  });
});
