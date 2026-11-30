import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { desiredTickets, orderIsPaid, refundedCents, splitCents, ticketsToRemove } from './square_link.ts';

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
