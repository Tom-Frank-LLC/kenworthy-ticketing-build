import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  desiredTickets,
  methodForSource,
  orderIsPaid,
  orderRecipient,
  refundedCents,
  returnLines,
  rowsToReturn,
  splitCents,
  ticketsToRemove,
} from './square_link.ts';

/**
 * Shapes are the ones production Square returned for MBC's Nutcracker payment
 * links on 2026-11-30: OPEN, a DIGITAL fulfillment left PROPOSED, a CAPTURED
 * card or a Cash App WALLET tender, net amount due 0, $10 + 6% per ticket.
 */

const MAP = new Map([
  ['VAR_5PM', 'showing-5pm'],
  ['VAR_2PM', 'showing-2pm'],
]);

const line = (over: Record<string, unknown> = {}) => ({
  uid: 'L1',
  name: 'MBC presents The Nutcracker',
  variation_name: 'December 12 at 5 PM',
  catalog_object_id: 'VAR_5PM',
  quantity: '4',
  total_tax_money: { amount: 240 },
  total_money: { amount: 4240 },
  ...over,
});

const order = (over: Record<string, unknown> = {}) => ({
  id: 'ORDER_A',
  state: 'OPEN',
  source: { name: 'Payment Links' },
  created_at: '2026-11-30T17:26:27.510Z',
  total_money: { amount: 4240 },
  net_amount_due_money: { amount: 0 },
  tenders: [{ id: 'PAY_A', payment_id: 'PAY_A', type: 'CARD', customer_id: 'CUST_A', card_details: { status: 'CAPTURED' } }],
  fulfillments: [{ type: 'DIGITAL', state: 'PROPOSED' }],
  line_items: [line()],
  ...over,
});

Deno.test('a paid payment-link order admits one person per ticket, priced as Square charged', () => {
  const got = desiredTickets([order()], MAP);
  assertEquals(got.map((t) => t.ref), ['sq:ORDER_A:L1:1', 'sq:ORDER_A:L1:2', 'sq:ORDER_A:L1:3', 'sq:ORDER_A:L1:4']);
  assertEquals(got.every((t) => t.showingId === 'showing-5pm' && t.paymentId === 'PAY_A' && t.customerId === 'CUST_A'), true);
  assertEquals(got.map((t) => [t.priceCents, t.taxCents]), [[1000, 60], [1000, 60], [1000, 60], [1000, 60]]);
});

Deno.test('tax that does not divide evenly still sums to what Square took', () => {
  const got = desiredTickets([order({ line_items: [line({ quantity: '3', total_tax_money: { amount: 179 }, total_money: { amount: 3179 } })] })], MAP);
  assertEquals(got.reduce((s, t) => s + t.priceCents + t.taxCents, 0), 3179);
  assertEquals(got.map((t) => t.taxCents), [60, 60, 59]);
});

Deno.test('a declined order admits nobody (the #431 shape)', () => {
  const declined = order({
    net_amount_due_money: { amount: 8480 },
    tenders: [{ id: 'P', payment_id: 'P', type: 'CARD', card_details: { status: 'FAILED' } }],
  });
  assertEquals(orderIsPaid(declined), false);
  assertEquals(desiredTickets([declined], MAP), []);
});

Deno.test('a Cash App order counts when paid, and not while the total is still due', () => {
  const wallet = { id: 'W', payment_id: 'W', type: 'WALLET', customer_id: 'CUST_W' };
  assertEquals(orderIsPaid(order({ tenders: [wallet] })), true);
  assertEquals(orderIsPaid(order({ tenders: [wallet], net_amount_due_money: { amount: 4240 } })), false);
});

Deno.test('lines on variations that are not ours are ignored', () => {
  const beer = line({ uid: 'L2', name: 'HD Hazy IPA', variation_name: 'Regular', catalog_object_id: 'VAR_BEER', quantity: '1' });
  const got = desiredTickets([order({ line_items: [line({ quantity: '1', total_tax_money: { amount: 60 }, total_money: { amount: 1060 } }), beer] })], MAP);
  assertEquals(got.map((t) => t.ref), ['sq:ORDER_A:L1:1']);
});

Deno.test('one order for both shows lands on both showings', () => {
  const two = order({
    line_items: [
      line({ uid: 'L1', quantity: '1', total_tax_money: { amount: 60 }, total_money: { amount: 1060 } }),
      line({ uid: 'L2', catalog_object_id: 'VAR_2PM', variation_name: 'December 12 at 2 PM', quantity: '2', total_tax_money: { amount: 120 }, total_money: { amount: 2120 } }),
    ],
  });
  assertEquals(desiredTickets([two], MAP).map((t) => t.showingId), ['showing-5pm', 'showing-2pm', 'showing-2pm']);
});

Deno.test('a full refund takes everyone off; a partial one the nearest whole tickets', () => {
  const full = order({ refunds: [{ status: 'COMPLETED', amount_money: { amount: 4240 } }] });
  assertEquals(desiredTickets([full], MAP), []);
  const one = order({ refunds: [{ status: 'COMPLETED', amount_money: { amount: 1060 } }] });
  assertEquals(desiredTickets([one], MAP).length, 3);
  // Price refunded without its tax: still one person fewer.
  const noTax = order({ refunds: [{ status: 'APPROVED', amount_money: { amount: 1000 } }] });
  assertEquals(desiredTickets([noTax], MAP).length, 3);
  // A rejected refund refunds nothing.
  const rejected = order({ refunds: [{ status: 'REJECTED', amount_money: { amount: 4240 } }] });
  assertEquals(refundedCents(rejected), 0);
  assertEquals(desiredTickets([rejected], MAP).length, 4);
});

Deno.test('splitCents keeps every cent', () => {
  assertEquals(splitCents(1001, 3), [334, 334, 333]);
  assertEquals(splitCents(0, 2), [0, 0]);
  assertEquals(splitCents(5, 0), []);
});

Deno.test('a refunded order takes its imported people off', () => {
  const refunded = order({ refunds: [{ status: 'COMPLETED', amount_money: { amount: 4240 } }] });
  const rows = [1, 2, 3, 4].map((n) => ({ square_import_ref: `sq:ORDER_A:L1:${n}`, status: 'confirmed' }));
  const desired = desiredTickets([refunded], MAP);
  assertEquals(ticketsToRemove(rows, desired, [refunded], MAP).length, 4);
});

Deno.test('an order outside the read window is not a refund', () => {
  // Sold seven months before the show: older than the lookback, so absent.
  const rows = [{ square_import_ref: 'sq:OLD_ORDER:L1:1', status: 'confirmed' }];
  assertEquals(ticketsToRemove(rows, [], [order()], MAP), []);
});

Deno.test('a mapping that moved to another variation takes nobody off', () => {
  const rows = [1, 2, 3, 4].map((n) => ({ square_import_ref: `sq:ORDER_A:L1:${n}`, status: 'confirmed' }));
  const moved = new Map([['VAR_5PM_NEW', 'showing-5pm']]);
  const desired = desiredTickets([order()], moved);
  assertEquals(desired, []);
  assertEquals(ticketsToRemove(rows, desired, [order()], moved), []);
});

Deno.test('rows already refunded, or still wanted, are left alone', () => {
  const rows = [
    { square_import_ref: 'sq:ORDER_A:L1:1', status: 'confirmed' },
    { square_import_ref: 'sq:ORDER_A:L1:2', status: 'refunded' },
  ];
  assertEquals(ticketsToRemove(rows, desiredTickets([order()], MAP), [order()], MAP), []);
});

// --- Every Square source (BRIEF-square-sales-import) ------------------------

Deno.test('each Square source is labelled for what it is, and our own orders are never imported', () => {
  assertEquals(methodForSource('Payment Links'), 'square_link');
  assertEquals(methodForSource('Square Online'), 'square_online');
  // Most register orders carry no source at all; the rest "Point of Sale".
  assertEquals(methodForSource(undefined), 'square_pos');
  assertEquals(methodForSource(''), 'square_pos');
  assertEquals(methodForSource('Point of Sale'), 'square_pos');
  assertEquals(methodForSource('Kenworthy Website'), null);
  assertEquals(desiredTickets([order({ source: { name: 'Kenworthy Website' } })], MAP), []);
  // An invoice is an invoice, not a walk-up at the register.
  assertEquals(methodForSource('Invoices'), 'square_invoice');
  // The older names for the same places (Square renamed them; the copy goes back to 2022).
  assertEquals(methodForSource('Checkout Link'), 'square_link');
  assertEquals(methodForSource('Square Online Store'), 'square_online');
  // A source nobody has seen yet is never passed off as the register.
  assertEquals(methodForSource('Square Appointments'), 'square_other');
});

// A paid invoice as Square returns one (order 01uPeR…, 16 Aug 2026): COMPLETED,
// a keyed card, a customer, no fulfillment. Its line here is one of our
// variations, which no invoice has carried yet; this is what one would become.
Deno.test('a ticket billed on a Square invoice is labelled as an invoice sale', () => {
  const invoice = order({
    id: 'INV_1',
    state: 'COMPLETED',
    source: { name: 'Invoices' },
    customer_id: 'CUST_1',
    fulfillments: [],
    net_amount_due_money: { amount: 0 },
    tenders: [{ id: 'PAY_I', payment_id: 'PAY_I', type: 'CARD', card_details: { status: 'CAPTURED', entry_method: 'KEYED' } }],
  });
  const got = desiredTickets([invoice], MAP);
  assertEquals(got.length > 0, true);
  assertEquals(got.every((t) => t.method === 'square_invoice' && t.customerId === 'CUST_1'), true);
  // Unpaid (OPEN, nothing tendered): nobody is admitted until it is paid.
  assertEquals(desiredTickets([{ ...invoice, state: 'OPEN', tenders: [], net_amount_due_money: { amount: 61800 } }], MAP), []);
});

// The Nutcracker 20 Dec register sale of 29 Oct 2026, as Square returned it:
// COMPLETED, no source, a captured card, 3 Preferred on a tiered variation.
const TIERED = new Map([['VAR_PREF_1PM', { showingId: 'showing-1pm', tierName: 'Preferred Seating' }]]);
const registerSale = order({
  id: 'REG_1',
  state: 'COMPLETED',
  source: undefined,
  total_money: { amount: 17490 },
  fulfillments: [],
  tenders: [{ id: 'PAY_R', payment_id: 'PAY_R', type: 'CARD', card_details: { status: 'CAPTURED' } }],
  line_items: [line({ uid: 'g0', catalog_object_id: 'VAR_PREF_1PM', quantity: '3', total_tax_money: { amount: 990 }, total_money: { amount: 17490 } })],
});

Deno.test('a register sale becomes square_pos tickets on its price tier', () => {
  const got = desiredTickets([registerSale], TIERED);
  assertEquals(got.length, 3);
  assertEquals(got.every((t) => t.method === 'square_pos' && t.tierName === 'Preferred Seating' && t.showingId === 'showing-1pm'), true);
  assertEquals(got.map((t) => t.priceCents + t.taxCents), [5830, 5830, 5830]);
  assertEquals(got[0].buyerName, null);
});

Deno.test('an unfinished or cancelled Square Online checkout admits nobody', () => {
  // DRAFT: a Square Online cart nobody paid for (2 Preferred on 20 Sep).
  assertEquals(orderIsPaid(order({ state: 'DRAFT', tenders: [], net_amount_due_money: { amount: 11660 } })), false);
  // CANCELED can still carry the tender it was cancelled from.
  assertEquals(orderIsPaid(order({ state: 'CANCELED' })), false);
  assertEquals(orderIsPaid(order({ state: 'COMPLETED' })), true);
});

Deno.test('a cancelled order takes its imported people off', () => {
  const cancelled = order({ state: 'CANCELED' });
  const rows = [1, 2, 3, 4].map((n) => ({ square_import_ref: `sq:ORDER_A:L1:${n}`, status: 'confirmed' }));
  assertEquals(ticketsToRemove(rows, desiredTickets([cancelled], MAP), [cancelled], MAP).length, 4);
});

Deno.test('Square Online names its buyer on the fulfillment', () => {
  const online = order({
    source: { name: 'Square Online' },
    fulfillments: [{ type: 'DIGITAL', state: 'PROPOSED', digital_details: { recipient: { display_name: 'Ada Lovelace', email_address: 'ada@example.org' } } }],
  });
  assertEquals(orderRecipient(online), { name: 'Ada Lovelace', email: 'ada@example.org' });
  const got = desiredTickets([online], MAP);
  assertEquals(got[0].method, 'square_online');
  assertEquals([got[0].buyerName, got[0].buyerEmail], ['Ada Lovelace', 'ada@example.org']);
  assertEquals(orderRecipient(order()), { name: null, email: null });
});

// A return order as production Square returned one on 20 Nov 2026: no line
// items, no tenders, a return naming the original order and line, a refund.
const returnOrder = (over: Record<string, unknown> = {}) => ({
  id: 'RET_1',
  state: 'COMPLETED',
  line_items: [],
  tenders: [],
  returns: [{ source_order_id: 'REG_1', return_line_items: [{ uid: 'r0', catalog_object_id: 'VAR_PREF_1PM', quantity: '1', source_line_item_uid: 'g0' }] }],
  refunds: [{ id: 'REFUND_1', status: 'APPROVED', amount_money: { amount: 5830 } }],
  ...over,
});

Deno.test('a return order names the sold line it takes back', () => {
  assertEquals(returnLines([returnOrder()], TIERED), [{
    returnOrderId: 'RET_1', returnLineUid: 'r0', sourceOrderId: 'REG_1', sourceLineUid: 'g0', quantity: 1, refundId: 'REFUND_1',
  }]);
  // It admits nobody itself.
  assertEquals(desiredTickets([returnOrder()], TIERED), []);
  // Not ours, or no refund behind it: nothing.
  assertEquals(returnLines([returnOrder()], MAP), []);
  assertEquals(returnLines([returnOrder({ refunds: [{ id: 'X', status: 'REJECTED' }] })], TIERED), []);
});

Deno.test('a return takes the last people of the line off, once', () => {
  const rows = [1, 2, 3].map((n) => ({ square_import_ref: `sq:REG_1:g0:${n}`, status: 'confirmed' }));
  assertEquals(rowsToReturn(rows, 1).map((r) => r.square_import_ref), ['sq:REG_1:g0:3']);
  // Already done: nobody else.
  const after = rows.map((r) => (r.square_import_ref.endsWith(':3') ? { ...r, status: 'refunded' } : r));
  assertEquals(rowsToReturn(after, 1), []);
  // A second return of one more.
  assertEquals(rowsToReturn(after, 2).map((r) => r.square_import_ref), ['sq:REG_1:g0:2']);
  // More returned than sold: everyone, no more.
  assertEquals(rowsToReturn(rows, 5).length, 3);
  // ref numbers compare as numbers, not strings (10 after 9).
  const many = Array.from({ length: 10 }, (_, i) => ({ square_import_ref: `sq:REG_1:g0:${i + 1}`, status: 'confirmed' }));
  assertEquals(rowsToReturn(many, 1)[0].square_import_ref, 'sq:REG_1:g0:10');
});
