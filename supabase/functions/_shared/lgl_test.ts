// Tests for the rule guarding a hand-edited donor email.
//
// Run: deno test --allow-env --node-modules-dir=none supabase/functions/_shared/lgl_test.ts
//
// syncDonationToLgl itself is all network and database and is exercised against
// the real LGL account, which has no sandbox — staging shares production's key,
// so a "test" sync writes a real donor record with no reversal path. What is
// testable here without touching any of that is the rule that decides whether an
// admin may put an address on a gift at all, and that is the part with teeth:
// let it through on an already-synced gift and the theatre ends up with two
// constituents for one human in its fundraising CRM.

import { assert, assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { donorEmailEditError } from './lgl.ts';

Deno.test('an emailless, unsynced gift accepts a valid address', () => {
  assertEquals(donorEmailEditError({ lgl_gift_id: null }, 'donor@example.com'), null);
});

Deno.test('surrounding whitespace is not what makes an address invalid', () => {
  assertEquals(donorEmailEditError({}, '  donor@example.com  '), null);
});

Deno.test('an already-synced gift is refused, and says where to fix it', () => {
  const err = donorEmailEditError({ lgl_gift_id: '4821' }, 'donor@example.com');
  assert(err, 'a synced gift must not accept an email edit');
  assertStringIncludes(err, 'Little Green Light');
});

Deno.test('the synced check runs before the format check', () => {
  // Otherwise a synced gift would report "not a valid address" for a bad input
  // and "saved" for a good one — telling the operator the wrong thing about why
  // the edit is refused.
  const err = donorEmailEditError({ lgl_gift_id: '4821' }, 'nonsense');
  assert(err);
  assertStringIncludes(err, 'Little Green Light');
});

Deno.test('an empty address is refused', () => {
  assert(donorEmailEditError({ lgl_gift_id: null }, ''));
  assert(donorEmailEditError({ lgl_gift_id: null }, '   '));
});

Deno.test('a malformed address is refused', () => {
  for (const bad of ['donor', 'donor@', '@example.com', 'donor@example', 'a b@example.com']) {
    assert(donorEmailEditError({}, bad), `${bad} should be refused`);
  }
});

Deno.test('an absurdly long address is refused', () => {
  const long = 'a'.repeat(250) + '@example.com';
  assert(donorEmailEditError({}, long));
});

// --- The donor's mailing address (BRIEF-donor-address) ----------------------
//
// syncDonationToLgl against a stand-in for LGL: fetch is replaced, so these
// prove what would be sent without sending anything. The real API shapes
// (POST /constituents with street_addresses; GET and POST
// /constituents/{id}/street_addresses, fields street/city/state/postal_code)
// are from LGL's API docs, read 6 Dec 2026.

import { hasAddress, lglAddressOf, syncDonationToLgl } from './lgl.ts';

const ADDR = { donor_street: '508 S Main St', donor_city: 'Moscow', donor_state: 'ID', donor_postal_code: '83843' };

function fakeAdmin(row: Record<string, unknown>) {
  const updates: Record<string, unknown>[] = [];
  const admin = {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            table === 'donations' ? { data: row, error: null } : { data: null, error: null },
        }),
      }),
      update: (u: Record<string, unknown>) => ({ eq: async () => { updates.push(u); return { error: null }; } }),
    }),
  };
  return { admin, updates };
}

type Call = { method: string; url: string; body: any };
function fakeLgl(routes: (c: Call) => Response | undefined) {
  const calls: Call[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string, init?: RequestInit) => {
    const c = { method: init?.method ?? 'GET', url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(c);
    return routes(c) ?? new Response('not stubbed', { status: 500 });
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = real; } };
}
const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });

const gift = (extra: Record<string, unknown> = {}) => ({
  id: 'don-1', amount_cents: 5000, donor_name: 'Ada Lovelace', donor_email: 'ada@example.org', donor_phone: null,
  status: 'completed', source: 'donate_page', lgl_gift_id: null, lgl_constituent_id: null,
  created_at: '2026-12-06T20:00:00Z', ...extra,
});

Deno.test('an address on a row is all four fields, or none', () => {
  assertEquals(lglAddressOf({ ...ADDR }), { street: '508 S Main St', city: 'Moscow', state: 'ID', postal_code: '83843' });
  assertEquals(lglAddressOf({ ...ADDR, donor_city: null }), null);
  assertEquals(lglAddressOf({}), null);
});

Deno.test('the same address in another spelling is already there', () => {
  const a = { street: '508 S. Main St', city: 'Moscow', state: 'ID', postal_code: '83843-1234' };
  assert(hasAddress([{ street: '508 s main st', postal_code: '83843' }], a));
  assert(!hasAddress([{ street: '508 S Main St', postal_code: '99163' }], a));
  assert(!hasAddress([], a));
});

Deno.test('a new donor is created with their address as preferred', async () => {
  Deno.env.set('LGL_API_KEY', 'test');
  const { admin, updates } = fakeAdmin(gift(ADDR));
  const lgl = fakeLgl((c) => {
    if (c.url.includes('/constituents/search')) return ok({ items: [] });
    if (c.method === 'POST' && c.url.endsWith('/constituents')) return ok({ id: 77 });
    if (c.method === 'POST' && c.url.endsWith('/constituents/77/gifts')) return ok({ id: 900 });
  });
  try {
    const r = await syncDonationToLgl(admin, 'don-1');
    assertEquals(r.ok, true);
    const create = lgl.calls.find((c) => c.method === 'POST' && c.url.endsWith('/constituents'))!;
    assertEquals(create.body.street_addresses, [
      { street: '508 S Main St', city: 'Moscow', state: 'ID', postal_code: '83843', is_preferred: true },
    ]);
    // Not added a second time afterwards.
    assertEquals(lgl.calls.some((c) => c.url.includes('/street_addresses')), false);
    assertEquals(updates.at(-1)?.lgl_sync_error, null);
  } finally { lgl.restore(); }
});

Deno.test('a donor LGL already has gets the address added, not as preferred, and only if new', async () => {
  Deno.env.set('LGL_API_KEY', 'test');
  const run = async (existing: unknown[]) => {
    const { admin, updates } = fakeAdmin(gift({ ...ADDR, lgl_constituent_id: '55' }));
    const lgl = fakeLgl((c) => {
      if (c.method === 'POST' && c.url.endsWith('/constituents/55/gifts')) return ok({ id: 901 });
      if (c.method === 'GET' && c.url.includes('/constituents/55/street_addresses')) return ok({ items: existing });
      if (c.method === 'POST' && c.url.endsWith('/constituents/55/street_addresses')) return ok({ id: 3 });
    });
    try {
      await syncDonationToLgl(admin, 'don-1');
      return { posts: lgl.calls.filter((c) => c.method === 'POST' && c.url.endsWith('/street_addresses')), updates };
    } finally { lgl.restore(); }
  };
  const fresh = await run([{ street: '1 Other Rd', postal_code: '83843' }]);
  assertEquals(fresh.posts.length, 1);
  assertEquals(fresh.posts[0].body.is_preferred, false);
  assertEquals(fresh.updates.at(-1)?.lgl_gift_id, '901');

  const known = await run([{ street: '508 S MAIN ST', postal_code: '83843' }]);
  assertEquals(known.posts.length, 0);
});

Deno.test('an address LGL would not take leaves the gift synced, with a note for staff', async () => {
  Deno.env.set('LGL_API_KEY', 'test');
  const { admin, updates } = fakeAdmin(gift({ ...ADDR, lgl_constituent_id: '55' }));
  const lgl = fakeLgl((c) => {
    if (c.method === 'POST' && c.url.endsWith('/constituents/55/gifts')) return ok({ id: 902 });
    if (c.url.includes('/street_addresses')) return new Response('nope', { status: 503 });
  });
  try {
    const r = await syncDonationToLgl(admin, 'don-1');
    assertEquals(r.ok, true);
    const last = updates.at(-1)!;
    assertEquals(last.lgl_gift_id, '902');
    assertStringIncludes(String(last.lgl_sync_error), 'mailing address was not added');
  } finally { lgl.restore(); }
});

Deno.test('a gift with no address sends none', async () => {
  Deno.env.set('LGL_API_KEY', 'test');
  const { admin } = fakeAdmin(gift());
  const lgl = fakeLgl((c) => {
    if (c.url.includes('/constituents/search')) return ok({ items: [] });
    if (c.method === 'POST' && c.url.endsWith('/constituents')) return ok({ id: 78 });
    if (c.method === 'POST' && c.url.endsWith('/gifts')) return ok({ id: 903 });
  });
  try {
    await syncDonationToLgl(admin, 'don-1');
    const create = lgl.calls.find((c) => c.method === 'POST' && c.url.endsWith('/constituents'))!;
    assertEquals('street_addresses' in create.body, false);
    assertEquals(lgl.calls.some((c) => c.url.includes('/street_addresses')), false);
  } finally { lgl.restore(); }
});
