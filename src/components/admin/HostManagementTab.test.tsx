import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

/**
 * A host's sign-in link works once and expires, so the Hosts tab resends one
 * from the host's row. The account goes by id: invite-staff reads the address
 * from auth, never from the (owner-editable) profile.
 */

let rows: Record<string, unknown[]> = {};
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const chain: Record<string, unknown> = {
        select: () => chain, order: () => chain, in: () => chain, eq: () => chain, range: () => chain,
        upsert: () => Promise.resolve({ error: null }),
        insert: () => Promise.resolve({ error: null }),
        then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: rows[table] ?? [], error: null }).then(ok),
      };
      return chain;
    },
    rpc: () => Promise.resolve({ data: null, error: null }),
  },
}));
const invoke = vi.fn();
vi.mock('@/lib/functions', () => ({ invokeFunction: (name: string, body: unknown) => invoke(name, body) }));
const AUTH = { isAdmin: true };
vi.mock('@/lib/auth', () => ({ useAuth: () => AUTH }));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import HostManagementTab from './HostManagementTab';

beforeEach(() => {
  invoke.mockReset();
  toast.error.mockReset();
  toast.success.mockReset();
  window.localStorage.clear();
  rows = {
    host_event_assignments: [{
      id: 'a_1', user_id: 'u_host', event_id: 'ev_1', live_performance_id: null, movie_id: null, created_at: '2026-11-30',
    }],
    events: [{ id: 'ev_1', title: 'Harvest Gala' }],
    profiles: [{ id: 'u_host', display_name: 'Rita Renter', email: 'stale@profile.example' }],
  };
});

describe('Hosts tab: Email a sign-in link', () => {
  it('asks invite-staff to resend by account id, not by address', async () => {
    invoke.mockResolvedValue({ email: 'rita@x.test', sign_in_url: 'https://site.test/host/login' });
    render(<HostManagementTab />);
    fireEvent.click(await screen.findByRole('button', { name: /email a sign-in link/i }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('invite-staff', { resend_host_link_for: 'u_host' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Sign-in email sent to rita@x.test', expect.anything()));
  });

  it('shows the refusal, for a staff account or a rate limit', async () => {
    invoke.mockRejectedValue(new Error('A sign-in email went to this address moments ago; wait a minute before sending another.'));
    render(<HostManagementTab />);
    fireEvent.click(await screen.findByRole('button', { name: /email a sign-in link/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/moments ago/)));
  });
});
