import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render as rtlRender, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { forwardRef, useEffect, useImperativeHandle, type ReactElement } from 'react';
import Donate from './Donate';
import { DEFAULT_DONATE_COPY } from '@/lib/donatePage';

/**
 * The newsletter signup for a gift goes from the browser, and only when the
 * donor leaves the box ticked. square-donation does not subscribe anyone (it
 * used to subscribe every donor, and the call never arrived), so this is the
 * one place the rule lives and the one place it is pinned.
 */

// The page's prose row. Each test may swap the result before rendering.
let copyResult: { data: unknown; error: unknown } = { data: null, error: null };
// What a save sends, and what it gets back (one row = saved, none = refused by RLS).
let updateResult: { data: unknown; error: unknown } = { data: [{ id: true }], error: null };
const updateSent = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ maybeSingle: () => Promise.resolve(copyResult) }),
      update: (row: unknown) => {
        updateSent(row);
        return { eq: () => ({ select: () => Promise.resolve(updateResult) }) };
      },
    }),
  },
}));

// Who is looking at the page. A patron unless a test says otherwise.
const NO_MFA = { currentLevel: null, nextLevel: null, verifiedFactors: [] };
let authState: Record<string, unknown> = { isStaff: false, loading: false, mfa: NO_MFA, mfaRequired: false };
vi.mock('@/lib/auth', () => ({ useAuth: () => authState }));
const STAFF = {
  isStaff: true,
  loading: false,
  mfa: { currentLevel: 'aal2', nextLevel: 'aal2', verifiedFactors: [{ id: 'f', status: 'verified' }] },
  mfaRequired: true,
};

const invokeFunction = vi.fn();
vi.mock('@/lib/functions', () => ({
  invokeFunction: (...args: unknown[]) => invokeFunction(...args),
}));

const subscribeToMailchimp = vi.fn();
vi.mock('@/lib/mailchimp', () => ({
  subscribeToMailchimp: (...args: unknown[]) => subscribeToMailchimp(...args),
}));

vi.mock('@/components/SquareCardForm', () => ({
  SquareCardForm: forwardRef<unknown, { onReadyChange?: (r: boolean) => void }>(
    function FakeCard({ onReadyChange }, ref) {
      useImperativeHandle(ref, () => ({ tokenize: async () => 'cnon:test', ready: true }));
      useEffect(() => { onReadyChange?.(true); }, []);
      return null;
    },
  ),
}));

const render = (ui: ReactElement) =>
  rtlRender(<HelmetProvider><MemoryRouter>{ui}</MemoryRouter></HelmetProvider>);

/** Name and email, and (the box opens ticked) a whole mailing address unless told not to. */
function fillDonor({ address = true }: { address?: boolean } = {}) {
  fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Ada Lovelace King' } });
  fireEvent.change(screen.getByLabelText('Email (for receipt)'), { target: { value: 'ada@example.com' } });
  if (!address) return;
  fireEvent.change(screen.getByLabelText(/Street address/), { target: { value: '508 S Main St' } });
  fireEvent.change(screen.getByLabelText(/^City/), { target: { value: 'Moscow' } });
  fireEvent.change(screen.getByLabelText(/^State/), { target: { value: 'ID' } });
  fireEvent.change(screen.getByLabelText(/^ZIP code/), { target: { value: '83843' } });
}

async function donate() {
  const button = screen.getByRole('button', { name: /^Donate/ });
  await waitFor(() => expect(button).not.toBeDisabled());
  fireEvent.click(button);
  await waitFor(() => expect(invokeFunction).toHaveBeenCalled());
}

describe('Donate newsletter', () => {
  beforeEach(() => {
    invokeFunction.mockReset();
    invokeFunction.mockResolvedValue({ success: true, receiptUrl: null });
    subscribeToMailchimp.mockReset();
  });

  it('asks, ticked by default, and subscribes the donor after the gift goes through', async () => {
    render(<Donate />);
    expect(screen.getByRole('checkbox', { name: /Email me about upcoming films/ })).toBeChecked();

    fillDonor();
    await donate();

    await waitFor(() => expect(subscribeToMailchimp).toHaveBeenCalledTimes(1));
    expect(subscribeToMailchimp.mock.calls[0][0]).toMatchObject({
      email: 'ada@example.com',
      first_name: 'Ada',
      last_name: 'Lovelace King',
      tags: ['donor'],
      source: 'donation',
    });
  });

  it('does not subscribe a donor who unticks the box', async () => {
    render(<Donate />);
    fireEvent.click(screen.getByRole('checkbox', { name: /Email me about upcoming films/ }));

    fillDonor();
    await donate();

    await new Promise((r) => setTimeout(r, 50));
    expect(subscribeToMailchimp).not.toHaveBeenCalled();
  });

  it('does not subscribe anyone when the gift fails', async () => {
    invokeFunction.mockResolvedValue({ success: false });
    render(<Donate />);

    fillDonor();
    await donate();

    await new Promise((r) => setTimeout(r, 50));
    expect(subscribeToMailchimp).not.toHaveBeenCalled();
  });
});

/**
 * "Add my mailing address to my donor record" (BRIEF-donor-address): optional,
 * ticked when the page opens (Tom, 7 Dec 2026), and sent only when ticked and
 * whole.
 */
describe('Donate mailing address', () => {
  beforeEach(() => {
    invokeFunction.mockReset();
    invokeFunction.mockResolvedValue({ success: true, receiptUrl: null });
  });

  it('opens ticked, and sends no address once the donor unticks it', async () => {
    render(<Donate />);
    const box = screen.getByRole('checkbox', { name: /Add my mailing address/ });
    expect(box).toBeChecked();
    expect(screen.getByLabelText(/Street address/)).toBeInTheDocument();
    fireEvent.click(box);
    expect(screen.queryByLabelText(/Street address/)).not.toBeInTheDocument();
    fillDonor({ address: false });
    await donate();
    expect(invokeFunction.mock.calls[0][1]).toMatchObject({ donorAddress: null });
  });

  it('sends the address once whole, and refuses half of one first', async () => {
    render(<Donate />);
    fillDonor({ address: false });
    fireEvent.change(screen.getByLabelText(/Street address/), { target: { value: '508 S Main St' } });
    const button = screen.getByRole('button', { name: /^Donate/ });
    await waitFor(() => expect(button).not.toBeDisabled());
    // The form's own required fields stop it here, in the browser; the page's
    // check (donorAddressError) and the server's are behind that.
    expect(screen.getByLabelText(/^City/)).toBeRequired();
    fireEvent.click(button);
    await new Promise((r) => setTimeout(r, 50));
    expect(invokeFunction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^City/), { target: { value: 'Moscow' } });
    fireEvent.change(screen.getByLabelText(/^State/), { target: { value: 'ID' } });
    fireEvent.change(screen.getByLabelText(/^ZIP code/), { target: { value: '83843' } });
    await donate();
    expect(invokeFunction.mock.calls[0][1]).toMatchObject({
      donorAddress: { street: '508 S Main St', city: 'Moscow', state: 'ID', postalCode: '83843' },
    });
  });
});

/**
 * A refused gift used to be reported only by a toast that was gone in seconds
 * (BRIEF-checkout-error-visibility). The banner is what stays.
 */
describe('Donate failure banner', () => {
  beforeEach(() => {
    invokeFunction.mockReset();
    subscribeToMailchimp.mockReset();
  });

  it("shows the server's refusal as a persistent alert with an icon, and clears it on the next attempt", async () => {
    invokeFunction.mockRejectedValueOnce(new Error('Your card was declined. Please try a different card.'));
    render(<Donate />);
    fillDonor();
    await donate();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Your card was declined. Please try a different card.');
    // Icon + text, not a colour-only node (WCAG 1.4.1); the message itself is
    // the high-contrast foreground colour, not the red.
    expect(alert.querySelector('svg')).not.toBeNull();
    expect(alert.querySelector('p')).not.toHaveClass('text-destructive');

    // Still there after the moment a toast would have gone.
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    // The next attempt clears it, and a success reaches the receipt as before.
    invokeFunction.mockResolvedValueOnce({ success: true, receiptUrl: null });
    fireEvent.click(screen.getByRole('button', { name: /^Donate/ }));
    expect(await screen.findByRole('heading', { name: 'Thank You' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows a fallback when the server gives no sentence', async () => {
    invokeFunction.mockResolvedValueOnce({ success: false });
    render(<Donate />);
    fillDonor();
    await donate();

    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't process your donation.");
  });
});

describe('Donate page content', () => {
  beforeEach(() => { copyResult = { data: { ...DEFAULT_DONATE_COPY }, error: null }; });

  it('offers $50, $100, $250 and $500, with $50 chosen', () => {
    render(<Donate />);
    const tiers = screen.getAllByRole('button', { name: /^\$\d+$/ });
    expect(tiers.map(b => b.textContent)).toEqual(['$50', '$100', '$250', '$500']);
    expect(tiers[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('no longer asks for in-kind gifts from a wish list', async () => {
    render(<Donate />);
    await screen.findByText(/Qualified Charitable Distribution/);
    expect(screen.queryByText(/in-kind gifts/i)).toBeNull();
    expect(screen.queryByText(/wish list/i)).toBeNull();
  });

  it('carries the December 2026 wording', async () => {
    const { container } = render(<Donate />);
    await screen.findByText(/covers about 70%/);
    const text = (container.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('covers about 70% of what we need');
    expect(text).toContain('The rest comes from passionate people like you. Your tax-deductible gift');
    expect(text).toContain('Would love to meet with you personally to discuss your desired level of giving.');
    expect(text).not.toContain('All gifts have value');
    expect(text).not.toContain('unforgettable experiences');
    expect(text).not.toContain("your family's level");
    expect(screen.getByRole('link', { name: 'Send us an email' }).getAttribute('href'))
      .toBe('mailto:support@kenworthy.org?subject=Donation%20Inquiry');
  });
});

describe('Donate page text staff saved', () => {
  it('shows what staff saved', async () => {
    copyResult = {
      data: { ...DEFAULT_DONATE_COPY, intro_html: '<p>Every seat <strong>matters</strong>.</p>' },
      error: null,
    };
    render(<Donate />);
    expect(await screen.findByText('matters')).toBeTruthy();
    expect(screen.queryByText(/covers about 70%/)).toBeNull();
  });

  it('hides a section staff emptied, heading and all', async () => {
    copyResult = { data: { ...DEFAULT_DONATE_COPY, ways_html: '<p></p>' }, error: null };
    render(<Donate />);
    await screen.findByText(/covers about 70%/);
    expect(screen.queryByText('Additional Ways to Support')).toBeNull();
    expect(screen.getByText('Or Mail Your Support')).toBeTruthy();
  });

  it('falls back to the built-in wording when the text cannot be read', async () => {
    copyResult = { data: null, error: { message: 'network down' } };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<Donate />);
    expect(await screen.findByText(/covers about 70%/)).toBeTruthy();
    expect(screen.getByText('Additional Ways to Support')).toBeTruthy();
  });

  it('never renders markup the sanitiser does not allow', async () => {
    copyResult = {
      data: { ...DEFAULT_DONATE_COPY, intro_html: '<p>Hi<img src=x onerror="alert(1)"><script>alert(2)</script></p>' },
      error: null,
    };
    const { container } = render(<Donate />);
    await screen.findByText('Hi');
    expect(container.querySelector('img, script')).toBeNull();
  });
});

describe('Editing the donate page in place', () => {
  beforeEach(() => {
    copyResult = { data: { ...DEFAULT_DONATE_COPY }, error: null };
    updateResult = { data: [{ id: true }], error: null };
    updateSent.mockReset();
    authState = STAFF;
  });
  afterEach(() => {
    authState = { isStaff: false, loading: false, mfa: NO_MFA, mfaRequired: false };
  });

  it('offers no Edit button to a patron', async () => {
    authState = { isStaff: false, loading: false, mfa: NO_MFA, mfaRequired: false };
    render(<Donate />);
    await screen.findByText(/covers about 70%/);
    expect(screen.queryByRole('button', { name: /edit page/i })).toBeNull();
  });

  it('offers no Edit button to staff who still owe their sign-in code', async () => {
    authState = { ...STAFF, mfa: { currentLevel: 'aal1', nextLevel: 'aal2', verifiedFactors: [{ id: 'f' }] } };
    render(<Donate />);
    await screen.findByText(/covers about 70%/);
    expect(screen.queryByRole('button', { name: /edit page/i })).toBeNull();
  });

  it('edits the title in place and saves every field', async () => {
    render(<Donate />);
    fireEvent.click(await screen.findByRole('button', { name: /edit page/i }));

    const title = screen.getByRole('textbox', { name: 'Page title' });
    // Still the page's <h1>, with the input inside it.
    expect(title.closest('h1')).not.toBeNull();
    fireEvent.change(title, { target: { value: 'Light the Marquee' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(updateSent).toHaveBeenCalledTimes(1));
    expect(updateSent.mock.calls[0][0]).toEqual({ ...DEFAULT_DONATE_COPY, heading: 'Light the Marquee' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Light the Marquee' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Page title' })).toBeNull();
  });

  it('keeps the edits and says so when the database refuses the save', async () => {
    updateResult = { data: [], error: null };
    render(<Donate />);
    fireEvent.click(await screen.findByRole('button', { name: /edit page/i }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Page title' }), { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/nothing was saved/i);
    expect(screen.getByRole('textbox', { name: 'Page title' })).toHaveValue('Changed');
  });

  it('refuses to save an empty title', async () => {
    render(<Donate />);
    fireEvent.click(await screen.findByRole('button', { name: /edit page/i }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Page title' }), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/title can.t be empty/i);
    expect(updateSent).not.toHaveBeenCalled();
  });

  it('throws the edits away on Cancel', async () => {
    render(<Donate />);
    fireEvent.click(await screen.findByRole('button', { name: /edit page/i }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Page title' }), { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

    expect(screen.getByRole('heading', { level: 1, name: 'Keep the Marquee Lit' })).toBeTruthy();
    expect(updateSent).not.toHaveBeenCalled();
  });

  it('shows an emptied section while editing, so it can be filled back in', async () => {
    copyResult = { data: { ...DEFAULT_DONATE_COPY, ways_html: '' }, error: null };
    render(<Donate />);
    await screen.findByText(/covers about 70%/);
    expect(screen.queryByText('Additional Ways to Support')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /edit page/i }));
    expect(screen.getByRole('textbox', { name: 'Other ways to give heading' })).toHaveValue('Additional Ways to Support');
  });

  it('will not edit the built-in fallback when the saved text could not be read', async () => {
    copyResult = { data: null, error: { message: 'network down' } };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<Donate />);
    await screen.findByText(/covers about 70%/);
    expect(screen.queryByRole('button', { name: /edit page/i })).toBeNull();
    expect(screen.getByText(/couldn.t be loaded, so it can.t be edited/)).toBeTruthy();
  });
});
