// Tests for the pure parts of donation acknowledgment.
//
// Run: deno test --allow-env --node-modules-dir=none supabase/functions/_shared/donations_test.ts
//
// Two things here are worth a test rather than a read-through. The receipt is a
// tax document: if the EIN, the amount, or the no-goods-or-services sentence is
// missing, a donor cannot substantiate the deduction the page promised them.
// And the tribute notice must never carry the amount — telling someone what a
// third party gave in their name is the kind of mistake you only find out about
// after it has been sent.

import { assert, assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  buildReceiptHtml,
  buildReceiptSubject,
  buildReceiptText,
  buildTributeHtml,
  buildTributeSubject,
  buildTributeText,
  dedicationPhrase,
  DONATION_TEXT_CAPS,
  donationSummaryFromRow,
  donorTextError,
  findLink,
  formatGiftDate,
  formatMoney,
  TAX_ID,
  withoutLinks,
  type DonationSummary,
  type DonorText,
} from './donations.ts';

const gift = (over: Partial<DonationSummary> = {}): DonationSummary => ({
  amountCents: 5000,
  donorName: 'Ada Lovelace',
  dedicationType: null,
  dedicateTo: null,
  notifyName: null,
  message: null,
  receiptUrl: null,
  createdAt: '2026-08-13T19:30:00.000Z',
  bundled: false,
  ...over,
});

Deno.test('formatMoney renders cents as dollars', () => {
  assertEquals(formatMoney(100), '$1.00');
  assertEquals(formatMoney(2550), '$25.50');
  assertEquals(formatMoney(0), '$0.00');
});

Deno.test('formatGiftDate is a date a person can read', () => {
  assertEquals(formatGiftDate('2026-08-13T19:30:00.000Z'), 'August 13, 2026');
  assertEquals(formatGiftDate('nonsense'), '');
});

Deno.test('dedicationPhrase needs both halves', () => {
  assertEquals(dedicationPhrase('in_honor', 'Grace Hopper'), 'In honor of Grace Hopper');
  assertEquals(dedicationPhrase('in_memory', 'Grace Hopper'), 'In memory of Grace Hopper');
  // A type with nobody named is not a dedication.
  assertEquals(dedicationPhrase('in_memory', '   '), null);
  assertEquals(dedicationPhrase(null, 'Grace Hopper'), null);
});

Deno.test('receipt carries what makes it a tax receipt', () => {
  const d = gift();
  const text = buildReceiptText(d);
  const html = buildReceiptHtml(d);

  for (const body of [text, html]) {
    assertStringIncludes(body, '$50.00');
    assertStringIncludes(body, TAX_ID);
    assertStringIncludes(body, '501(c)(3)');
    assertStringIncludes(body, 'No goods or services were provided');
    assertStringIncludes(body, 'August 13, 2026');
  }
  // The subject drops dead cents; the body keeps the exact figure.
  assertStringIncludes(buildReceiptSubject(d), '$50 gift');
  assertStringIncludes(text, 'Hi Ada,');
});

Deno.test('receipt names the dedication and links the Square receipt when there is one', () => {
  const d = gift({
    dedicationType: 'in_memory',
    dedicateTo: 'Alan Turing',
    receiptUrl: 'https://squareup.com/receipt/preview/abc123',
  });
  assertStringIncludes(buildReceiptText(d), 'In memory of Alan Turing');
  assertStringIncludes(buildReceiptHtml(d), 'In memory of Alan Turing');
  assertStringIncludes(buildReceiptHtml(d), 'https://squareup.com/receipt/preview/abc123');

  // And says nothing about a card receipt when Square gave us no link — which
  // is every sandbox charge, the case that started all this.
  assert(!buildReceiptText(gift()).includes('Card receipt'));
});

Deno.test('a bundled gift says the tickets came separately and were the taxed part', () => {
  const bundled = buildReceiptText(gift({ bundled: true }));
  assertStringIncludes(bundled, 'your gift was not taxed');
  assertStringIncludes(bundled, 'tickets are confirmed');
  // A standalone gift has no tickets to explain.
  assert(!buildReceiptText(gift()).includes('tickets are confirmed'));
});

Deno.test('tribute notice never states the amount', () => {
  const d = gift({
    amountCents: 25000,
    dedicationType: 'in_honor',
    dedicateTo: 'Grace Hopper',
    notifyName: 'Margaret Hamilton',
    message: 'Thinking of you today.',
  });

  for (const body of [buildTributeText(d), buildTributeHtml(d)]) {
    assert(!body.includes('250.00'), 'the tribute notice must not disclose the gift amount');
    assert(!body.includes('$'), 'the tribute notice must carry no money at all');
    assertStringIncludes(body, 'Ada Lovelace');
    assertStringIncludes(body, 'in honor of Grace Hopper');
    assertStringIncludes(body, 'Thinking of you today.');
  }
  assertStringIncludes(buildTributeText(d), 'Hi Margaret,');
  assertStringIncludes(buildTributeSubject(d), 'in your honor');
});

Deno.test('an in-memory tribute is worded for a death, not a birthday', () => {
  const d = gift({
    dedicationType: 'in_memory',
    dedicateTo: 'Alan Turing',
    notifyName: 'Joan Clarke',
  });
  assertStringIncludes(buildTributeSubject(d), 'in memory of someone you love');
  assertStringIncludes(buildTributeText(d), 'in memory of Alan Turing');
});

Deno.test('an anonymous donor is described, not left blank', () => {
  const d = gift({
    donorName: null,
    dedicationType: 'in_honor',
    dedicateTo: 'Grace Hopper',
    notifyName: null,
  });
  assertStringIncludes(buildTributeText(d), 'Someone has made a donation');
  assertStringIncludes(buildTributeText(d), 'Hi there,');
  assertStringIncludes(buildReceiptText(gift({ donorName: null })), 'Hi there,');
});

Deno.test('donor-supplied text is escaped into the HTML', () => {
  const d = gift({
    donorName: '<script>alert(1)</script>',
    dedicationType: 'in_honor',
    dedicateTo: 'Ada & Co',
    notifyName: 'Someone',
    message: '<img src=x onerror=alert(1)>',
  });
  const html = buildTributeHtml(d);
  assert(!html.includes('<script>'), 'donor name must not reach the DOM as markup');
  assert(!html.includes('<img src=x'), 'the message must not reach the DOM as markup');
  assertStringIncludes(html, 'Ada &amp; Co');
});

Deno.test('the receipt spells organization the way the IRS does', () => {
  // This sentence exists to substantiate a deduction, so its spelling is not a
  // house-style choice.
  const text = buildReceiptText(gift());
  assertStringIncludes(text, '501(c)(3) non-profit organization');
  assertEquals(text.includes('organisation'), false);
  assertEquals(buildReceiptHtml(gift()).includes('organisation'), false);
});

Deno.test('the subject drops cents it does not need, and keeps the ones it does', () => {
  assertStringIncludes(buildReceiptSubject(gift({ amountCents: 5000 })), '$50 gift');
  assertStringIncludes(buildReceiptSubject(gift({ amountCents: 5250 })), '$52.50 gift');
  // The receipt body still states the exact amount — it is a tax record.
  assertStringIncludes(buildReceiptText(gift({ amountCents: 5000 })), 'Gift: $50.00');
});

Deno.test('the receipt says who was told, and only when someone was', () => {
  const told = gift({
    dedicationType: 'in_memory',
    dedicateTo: 'Jane Doe',
    notifyName: 'John Doe',
    notifyEmail: 'john@example.com',
  });
  assertStringIncludes(buildReceiptText(told), 'We will also notify John Doe of your gracious gift.');
  assertStringIncludes(buildReceiptHtml(told), 'We will also notify John Doe');

  // A name with no address means the tribute was never addressed — the send is
  // gated on notify_email, so claiming otherwise would be a lie on a receipt.
  const notTold = gift({
    dedicationType: 'in_memory',
    dedicateTo: 'Jane Doe',
    notifyName: 'John Doe',
    notifyEmail: null,
  });
  assertEquals(buildReceiptText(notTold).includes('We will also notify'), false);

  // And a dedication is required too, for the same reason.
  const noDedication = gift({ notifyName: 'John Doe', notifyEmail: 'john@example.com' });
  assertEquals(buildReceiptText(noDedication).includes('We will also notify'), false);

  // An ordinary gift never mentions it.
  assertEquals(buildReceiptText(gift()).includes('We will also notify'), false);
});

// ---------------------------------------------------------------------------
// Donor-supplied text: caps and links (audit L16)
// ---------------------------------------------------------------------------

const text = (over: Partial<DonorText> = {}): DonorText => ({
  donorName: 'Ada Lovelace',
  donorEmail: 'ada@example.com',
  donorPhone: null,
  dedicateTo: 'Charles Babbage',
  notifyName: 'Charles',
  notifyEmail: 'charles@example.com',
  message: 'Thinking of you today — see you at the next silent film.',
  ...over,
});

Deno.test('an ordinary tribute passes, emails included', () => {
  assertEquals(donorTextError(text()), null);
});

Deno.test('every way a mail client would make a link is found', () => {
  for (const lure of [
    'claim your refund at https://evil.example/r',
    'go to http://x.co',
    'visit www.kenworthy-refunds.net now',
    'see refunds-kenworthy.com/claim',
    'bit.ly/abc123',
    'write to support@evil.org',
    'EVIL.COM',
    'xn--80ak6aa92e.xn--p1ai',
  ]) {
    assert(findLink(lure), `should find a link in: ${lure}`);
  }
});

Deno.test('names and ordinary punctuation are not links', () => {
  for (const ok of [
    'J.Smith',
    'St.Louis',
    'Dr. Ada Lovelace, Ph.D.',
    'e.g. the 1926 projector',
    'Mr. & Mrs. J.R.R. Tolkien',
    'We loved it... thank you',
    'In memory of Mary-Jo, 1950-2026',
  ]) {
    assertEquals(findLink(ok), null, ok);
  }
});

Deno.test('a link anywhere that reaches an email as prose is refused, quoting it', () => {
  for (const field of ['message', 'donorName', 'dedicateTo', 'notifyName'] as const) {
    const err = donorTextError(text({ [field]: 'Claim at evil.example.com today' }));
    assert(err, field);
    assertStringIncludes(err!, '"evil.example.com"');
  }
});

Deno.test('every field has a cap, and a long one is refused by name', () => {
  assertEquals(donorTextError(text({ message: 'a'.repeat(DONATION_TEXT_CAPS.message) })), null);
  assertStringIncludes(donorTextError(text({ message: 'a'.repeat(DONATION_TEXT_CAPS.message + 1) }))!, 'message');
  assertStringIncludes(donorTextError(text({ donorName: 'a'.repeat(201) }))!, 'Your name');
  assertStringIncludes(donorTextError(text({ dedicateTo: 'a'.repeat(201) }))!, 'honors');
  assertStringIncludes(donorTextError(text({ notifyName: 'a'.repeat(201) }))!, 'notify');
  assert(donorTextError(text({ notifyEmail: `${'a'.repeat(320)}@x.com` })));
  assert(donorTextError(text({ donorPhone: '1'.repeat(41) })));
});

Deno.test('a stored row cannot carry a link into either email, whatever wrote it', () => {
  const summary = donationSummaryFromRow({
    amount_cents: 100,
    donor_name: 'Refunds at evil.com',
    dedication_type: 'in_honor',
    dedicate_to: 'see www.evil.net',
    notify_name: 'Pat',
    notify_email: 'pat@example.com',
    message: 'Your refund: https://evil.example/claim — act now',
    square_receipt_url: 'https://squareup.com/receipt/preview/abc',
    created_at: '2026-10-06T12:00:00.000Z',
    source: 'donate_page',
  });
  for (const html of [buildTributeHtml(summary), buildReceiptHtml(summary)]) {
    assert(!html.includes('evil'), 'no lure in the rendered email');
  }
  for (const body of [buildTributeText(summary), buildReceiptText(summary)]) {
    assert(!body.includes('evil'), 'no lure in the plain-text email');
  }
  assertStringIncludes(buildTributeText(summary), '[link removed]');
  // Our own links are not donor text and are untouched.
  assertEquals(summary.receiptUrl, 'https://squareup.com/receipt/preview/abc');
  assertEquals(withoutLinks(null), null);
});

// --- The donor's mailing address (BRIEF-donor-address) ----------------------

import { addressColumns, readDonorAddress } from './donations.ts';

Deno.test('no address, or a blank one, is no address', () => {
  for (const raw of [undefined, null, {}, { street: ' ', city: '', state: '', postalCode: '' }]) {
    assertEquals(readDonorAddress(raw), { ok: true, address: null });
  }
  assertEquals(addressColumns(null), { donor_street: null, donor_city: null, donor_state: null, donor_postal_code: null });
});

Deno.test('a whole address is kept, tidied', () => {
  const r = readDonorAddress({ street: ' 508  S Main St ', city: 'Moscow', state: 'ID', postalCode: '83843' });
  assertEquals(r, { ok: true, address: { street: '508 S Main St', city: 'Moscow', state: 'ID', postalCode: '83843' } });
});

Deno.test('half an address is refused, naming what is missing', () => {
  const r = readDonorAddress({ street: '508 S Main St', city: '', state: 'ID', postalCode: '' });
  assertEquals(r.ok, false);
  if (!r.ok) assertStringIncludes(r.error, 'city, ZIP code');
});

Deno.test('an over-long or malformed address is refused', () => {
  assertEquals(readDonorAddress({ street: 'x'.repeat(201), city: 'a', state: 'b', postalCode: 'c' }).ok, false);
  assertEquals(readDonorAddress('508 S Main St').ok, false);
  assertEquals(readDonorAddress(['a']).ok, false);
});
