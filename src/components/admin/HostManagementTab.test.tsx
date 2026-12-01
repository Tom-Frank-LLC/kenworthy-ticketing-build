import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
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

beforeAll(() => {
  // jsdom has neither; Radix's popper and cmdk reach both.
  Element.prototype.scrollIntoView = () => {};
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

const RENTAL = {
  applicant_name: 'Rita Renter', proposed_date: '2026-12-06', signed_pdf_sha256: 'aa11',
  linked_event_id: null, linked_live_performance_id: null, linked_movie_id: null,
};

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

describe('Hosts tab: Send host access link', () => {
  it('asks invite-staff to resend by account id, not by address', async () => {
    invoke.mockResolvedValue({ email: 'rita@x.test', sign_in_url: 'https://site.test/host/access' });
    render(<HostManagementTab />);
    fireEvent.click(await screen.findByRole('button', { name: /send host access link/i }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('invite-staff', { resend_host_link_for: 'u_host' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Host access link sent to rita@x.test', expect.anything()));
  });

  it('shows the refusal, for a staff account or a rate limit', async () => {
    invoke.mockRejectedValue(new Error('An access link went to this address moments ago; wait a minute before sending another.'));
    render(<HostManagementTab />);
    fireEvent.click(await screen.findByRole('button', { name: /send host access link/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/moments ago/)));
  });
});

describe('Hosts tab: one way to assign a host', () => {
  it('assigns by email under "Assign a Host", with no account search', async () => {
    render(<HostManagementTab />);
    expect(await screen.findByText('Assign a Host')).toBeTruthy();
    expect(screen.queryByText(/invite a host by email/i)).toBeNull();
    expect(screen.queryByPlaceholderText(/search users/i)).toBeNull();
    expect(screen.getByRole('button', { name: /assign host/i })).toBeTruthy();
  });
});

describe('Hosts tab: the rental contract on a host row', () => {
  it('shows a linked contract instead of offering a choice', async () => {
    rows.rental_requests = [{ ...RENTAL, id: 'r_1', event_title: 'Harvest Gala rental', linked_event_id: 'ev_1' }];
    render(<HostManagementTab />);
    expect(await screen.findByText('Contract signed')).toBeTruthy();
    expect(screen.getByRole('button', { name: /change the rental contract for harvest gala/i })).toBeTruthy();
    // The production picker in the form is the only one on the page.
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
  });

  it("offers only unlinked contracts, never another production's", async () => {
    rows.rental_requests = [
      { ...RENTAL, id: 'r_free', event_title: 'Unlinked rental' },
      { ...RENTAL, id: 'r_taken', event_title: 'Someone else\'s rental', linked_event_id: 'ev_other' },
    ];
    render(<HostManagementTab />);
    const picker = await screen.findByRole('combobox', { name: /rental contract for harvest gala/i });
    expect(picker.textContent).toContain('Link its rental contract');
    fireEvent.click(picker);
    expect(await screen.findByText(/Unlinked rental/)).toBeTruthy();
    expect(screen.queryByText(/Someone else's rental/)).toBeNull();
  });
});
