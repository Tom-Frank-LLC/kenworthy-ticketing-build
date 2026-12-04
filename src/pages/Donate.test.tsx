import { describe, it, expect, vi, beforeEach } from 'vitest';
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
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ maybeSingle: () => Promise.resolve(copyResult) }),
    }),
  },
}));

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

function fillDonor() {
  fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Ada Lovelace King' } });
  fireEvent.change(screen.getByLabelText('Email (for receipt)'), { target: { value: 'ada@example.com' } });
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

describe('Donate page text from Pages > Donate', () => {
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
