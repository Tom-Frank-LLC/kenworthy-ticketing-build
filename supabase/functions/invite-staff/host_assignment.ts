// Which production a host invite assigns (BRIEF-host-magic-link-view).
// Kept apart from index.ts so it can be tested without serving anything.

export type ProductionTable = 'events' | 'live_performances' | 'movies';

export interface HostAssignment {
  table: ProductionTable;
  column: 'event_id' | 'live_performance_id' | 'movie_id';
  id: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `{ kind, id }` from the admin tab, as the table and column to write.
 * null when absent (an ordinary invite), 'invalid' when present but malformed:
 * a malformed one is refused, never treated as absent, or a typo would quietly
 * send a renter a set-a-password invite instead.
 */
export function parseHostAssignment(raw: unknown): HostAssignment | null | 'invalid' {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object') return 'invalid';
  const { kind, id } = raw as { kind?: unknown; id?: unknown };
  if (typeof id !== 'string' || !UUID_RE.test(id)) return 'invalid';
  if (kind === 'event') return { table: 'events', column: 'event_id', id };
  if (kind === 'live_performance') return { table: 'live_performances', column: 'live_performance_id', id };
  if (kind === 'movie') return { table: 'movies', column: 'movie_id', id };
  return 'invalid';
}

/** The account id a resend names, or null when it is not one. */
export function parseResendTarget(raw: unknown): string | null {
  return typeof raw === 'string' && UUID_RE.test(raw) ? raw : null;
}

const PRIVILEGED_ROLES = ['staff', 'admin', 'superadmin'];

/**
 * Why a fresh host sign-in email must not go to this account, or null when it
 * may. A privileged account's emailed-link session is aal1 and sees nothing,
 * so it is told to use the staff sign-in instead; an account that is not a
 * host, or hosts nothing, would get a link to an empty page (and the email
 * hook would drop a link to a role-less account anyway).
 */
export function hostLinkRefusal(heldRoles: string[], assignmentCount: number): { error: string; status: number } | null {
  if (heldRoles.some(r => PRIVILEGED_ROLES.includes(r))) {
    return {
      error: 'This account holds a staff role, so it signs in with the staff sign-in (password and authenticator code), not an emailed link.',
      status: 409,
    };
  }
  if (!heldRoles.includes('host')) return { error: 'That account is not a host.', status: 409 };
  if (assignmentCount < 1) return { error: 'That host is not assigned to any production yet.', status: 409 };
  return null;
}
