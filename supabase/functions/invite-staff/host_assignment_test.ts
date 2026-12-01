import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { hostLinkRefusal, parseHostAssignment, parseResendTarget } from './host_assignment.ts';

const ID = '10000000-0000-0000-0000-000000000001';

Deno.test('no host_assignment is an ordinary invite', () => {
  assertEquals(parseHostAssignment(undefined), null);
  assertEquals(parseHostAssignment(null), null);
});

Deno.test('each kind names its own table and column', () => {
  assertEquals(parseHostAssignment({ kind: 'event', id: ID }), { table: 'events', column: 'event_id', id: ID });
  assertEquals(parseHostAssignment({ kind: 'live_performance', id: ID }),
    { table: 'live_performances', column: 'live_performance_id', id: ID });
  assertEquals(parseHostAssignment({ kind: 'movie', id: ID }), { table: 'movies', column: 'movie_id', id: ID });
});

Deno.test('a malformed one is refused, not read as absent', () => {
  assertEquals(parseHostAssignment('movie'), 'invalid');
  assertEquals(parseHostAssignment({ kind: 'movie' }), 'invalid');
  assertEquals(parseHostAssignment({ kind: 'movie', id: 'not-a-uuid' }), 'invalid');
  assertEquals(parseHostAssignment({ kind: 'showing', id: ID }), 'invalid');
  // Only the three production tables: never a table name passed through.
  assertEquals(parseHostAssignment({ kind: 'user_roles', id: ID }), 'invalid');
});

Deno.test('a resend names an account by id, nothing else', () => {
  assertEquals(parseResendTarget('1b0481f3-9a45-433e-915c-a0d3b565bc93'), '1b0481f3-9a45-433e-915c-a0d3b565bc93');
  assertEquals(parseResendTarget('renter@example.org'), null);
  assertEquals(parseResendTarget(undefined), null);
  assertEquals(parseResendTarget(42), null);
});

Deno.test('a fresh sign-in email goes only to a host-only account with a production', () => {
  assertEquals(hostLinkRefusal(['regular_user', 'host'], 1), null);
  assertEquals(hostLinkRefusal(['host', 'staff'], 1)?.status, 409);
  assertEquals(hostLinkRefusal(['host', 'superadmin'], 3)?.error.includes('staff sign-in'), true);
  assertEquals(hostLinkRefusal(['regular_user'], 1)?.error, 'That account is not a host.');
  assertEquals(hostLinkRefusal(['host'], 0)?.error, 'That host is not assigned to any production yet.');
});
