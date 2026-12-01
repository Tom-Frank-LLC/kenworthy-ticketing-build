import { describe, it, expect, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';

/**
 * A sign-in that happens on the page (a host typing their emailed code) must
 * not show the new user with no roles. /host saw exactly that, a signed-in user
 * who was "not a host", and sent a host with a valid code to the home page.
 */

let authCallback: (event: string, session: unknown) => void = () => {};
let resolveRoles: (rows: { role: string }[]) => void = () => {};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: (cb: typeof authCallback) => {
        authCallback = cb;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
    from: () => ({
      select: () => ({
        eq: () => new Promise(r => { resolveRoles = rows => r({ data: rows }); }),
      }),
    }),
  },
}));
vi.mock('@/lib/auditClient', () => ({ logAuthEvent: vi.fn(), logFailedLogin: vi.fn() }));
vi.mock('@/lib/signOutDevice', () => ({ signOutDevice: vi.fn() }));
vi.mock('@/lib/mfa', () => ({
  NO_MFA: {},
  needsCode: () => false,
  readMfaState: () => Promise.resolve({}),
  fetchMfaRequired: () => Promise.resolve(false),
}));

import { AuthProvider, useAuth } from './auth';

function Probe() {
  const { user, isHost, loading } = useAuth();
  return <p data-testid="state">{`${user ? 'user' : 'none'} ${isHost ? 'host' : 'not-host'} ${loading ? 'loading' : 'ready'}`}</p>;
}

const state = () => screen.getByTestId('state').textContent;

describe('AuthProvider', () => {
  it('holds loading after a sign-in until that user\'s roles arrive', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await act(async () => {});
    expect(state()).toBe('none not-host ready');

    await act(async () => { authCallback('SIGNED_IN', { user: { id: 'h1' } }); });
    // The moment that broke /host: a user, no roles yet. It must read as loading.
    expect(state()).toBe('user not-host loading');

    await act(async () => { resolveRoles([{ role: 'host' }]); });
    expect(state()).toBe('user host ready');

    // A token refresh for the same user does not blank the page again.
    await act(async () => { authCallback('TOKEN_REFRESHED', { user: { id: 'h1' } }); });
    expect(state()).toBe('user host ready');
  });
});
