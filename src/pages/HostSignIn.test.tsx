import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * Event Host Access (/host/access). A host's email carries a code and no
 * one-click link, so a host who already has one types it straight in. Asking
 * for another would replace it.
 */

const AUTH = { user: null, isHost: false, loading: false };
vi.mock('@/lib/auth', () => ({ useAuth: () => AUTH }));
const request = vi.fn();
const verify = vi.fn();
vi.mock('@/lib/hostSignIn', () => ({
  LINK_SENT_MESSAGE: "If that address is set up as a host, we've emailed it an access code.",
  isSignInCode: (raw: string) => /^\d{6,10}$/.test(raw.replace(/\s+/g, '')),
  requestHostSignInLink: (e: string) => request(e),
  verifyHostSignInCode: (e: string, c: string) => verify(e, c),
}));
vi.mock('@/components/SEO', () => ({ SEO: () => null }));

import HostSignIn from './HostSignIn';

beforeEach(() => {
  request.mockReset().mockResolvedValue(null);
  verify.mockReset().mockResolvedValue(undefined);
});

const page = () => render(<MemoryRouter><HostSignIn /></MemoryRouter>);
const typeEmail = (v: string) => fireEvent.change(screen.getByLabelText('Email'), { target: { value: v } });

describe('Event Host Access', () => {
  it('takes a code the host already has, without sending another', async () => {
    page();
    typeEmail('rita@x.test');
    fireEvent.click(screen.getByRole('button', { name: 'I already have a code' }));
    fireEvent.change(await screen.findByLabelText('Code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByRole('button', { name: 'Access event dashboard' }));
    await waitFor(() => expect(verify).toHaveBeenCalledWith('rita@x.test', '482913'));
    expect(request).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('asks for the address before taking a code', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: 'I already have a code' }));
    expect(screen.getByText(/enter your email address first/i)).toBeTruthy();
    expect(screen.queryByLabelText('Code')).toBeNull();
  });

  it('emails a new code and says so', async () => {
    page();
    typeEmail('rita@x.test');
    fireEvent.click(screen.getByRole('button', { name: 'Email me an access code' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/emailed it an access code/);
    expect(request).toHaveBeenCalledWith('rita@x.test');
  });
});
