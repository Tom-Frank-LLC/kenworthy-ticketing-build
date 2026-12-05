import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { mapCatalogObjects, mapOrder, paidAt, paymentsToLookUp } from './square_mirror.ts';

// Shapes are trimmed from production orders read on 2026-12-04 (Oct 2026 and
// Dec 2024), keeping the fields the mapping reads.

const usd = (amount: number) => ({ amount, currency: 'USD' });

const registerSale = {
  id: 'ORD_SALE',
  location_id: 'LOC',
  state: 'COMPLETED',
  source: { name: 'Point of Sale' },
  created_by_team_member_id: 'TM1',
  created_at: '2026-10-03T16:40:00.000Z',
  updated_at: '2026-10-03T16:40:01.000Z',
  closed_at: '2026-10-03T16:40:01.000Z',
  version: 4,
  line_items: [
    {
      uid: 'L1', name: 'Met Live in HD: COSÌ FAN TUTTE', variation_name: 'Adult ~ Saturday, October 3 at 10 AM',
      catalog_object_id: 'VAR_MET', item_type: 'ITEM', quantity: '2',
      base_price_money: usd(2000), gross_sales_money: usd(4000), total_discount_money: usd(0),
      total_tax_money: usd(240), total_money: usd(4240),
    },
    {
      uid: 'L2', name: 'Kenworthy Film Pass Redeemed', variation_name: 'Regular', catalog_object_id: 'VAR_REDEEM',
      item_type: 'ITEM', quantity: '1', base_price_money: usd(0), gross_sales_money: usd(0),
      total_discount_money: usd(0), total_tax_money: usd(0), total_money: usd(0),
    },
    {
      uid: 'L3', name: 'Wine Raffle', item_type: 'CUSTOM_AMOUNT', quantity: '1', note: 'table 4',
      base_price_money: usd(500), gross_sales_money: usd(500), total_discount_money: usd(0),
      total_tax_money: usd(0), total_money: usd(500),
    },
  ],
  tenders: [
    {
      id: 'T1', payment_id: 'PAY1', type: 'CARD', created_at: '2026-10-03T16:40:00.500Z',
      amount_money: usd(4740), tip_money: usd(0),
      card_details: { status: 'CAPTURED', card: { card_brand: 'VISA', last_4: '1111', fingerprint: 'x' } },
    },
  ],
  total_money: usd(4740), total_tax_money: usd(240), total_discount_money: usd(0), total_tip_money: usd(0),
  total_service_charge_money: usd(0),
  return_amounts: { total_money: usd(2120) },
};

const returnOrder = {
  id: 'ORD_RETURN',
  location_id: 'LOC',
  state: 'COMPLETED',
  created_at: '2026-10-04T18:00:00.000Z',
  updated_at: '2026-10-04T18:00:00.000Z',
  closed_at: '2026-10-04T18:00:00.000Z',
  returns: [
    {
      uid: 'R', source_order_id: 'ORD_SALE',
      return_line_items: [
        {
          uid: 'RL1', source_line_item_uid: 'L1', name: 'Met Live in HD: COSÌ FAN TUTTE', quantity: '1',
          catalog_object_id: 'VAR_MET', variation_name: 'Adult ~ Saturday, October 3 at 10 AM', item_type: 'ITEM',
          base_price_money: usd(2000), gross_return_money: usd(2000), total_tax_money: usd(120),
          total_discount_money: usd(0), total_money: usd(2120),
        },
      ],
    },
  ],
  tenders: [],
  total_money: usd(0),
};

Deno.test('a register sale: order, every line (a $0 redemption and a custom amount too), and its card tender', () => {
  const { order, lines, tenders } = mapOrder(registerSale);
  assertEquals(order.state, 'COMPLETED');
  assertEquals(order.source_name, 'Point of Sale');
  assertEquals(order.team_member_id, 'TM1');
  assertEquals(order.total_cents, 4740);
  assertEquals(order.returned_cents, 2120);
  assertEquals(order.paid_at, '2026-10-03T16:40:00.500Z'); // its one payment
  assertEquals(lines.map((l) => [l.uid, l.kind, l.quantity, l.gross_sales_cents, l.total_cents]), [
    ['L1', 'sale', 2, 4000, 4240],
    ['L2', 'sale', 1, 0, 0],
    ['L3', 'sale', 1, 500, 500],
  ]);
  assertEquals(lines[2].catalog_object_id, null);
  assertEquals(lines[2].note, 'table 4');
  assertEquals(tenders, [{
    id: 'T1', order_id: 'ORD_SALE', payment_id: 'PAY1', type: 'CARD', status: 'CAPTURED',
    amount_cents: 4740, tip_cents: 0, card_brand: 'VISA', created_at: '2026-10-03T16:40:00.500Z',
  }]);
  // No card number, last four or fingerprint is kept.
  assertEquals(JSON.stringify(tenders).includes('1111'), false);
});

Deno.test('a return order: its lines are kind return, pointing at the sold line; the original is untouched', () => {
  const { order, lines } = mapOrder(returnOrder);
  // A completed return order with no tender of its own is dated when it closed.
  assertEquals(order.paid_at, '2026-10-04T18:00:00.000Z');
  assertEquals(lines, [{
    order_id: 'ORD_RETURN', uid: 'RL1', kind: 'return', catalog_object_id: 'VAR_MET', item_type: 'ITEM',
    name: 'Met Live in HD: COSÌ FAN TUTTE', variation_name: 'Adult ~ Saturday, October 3 at 10 AM', quantity: 1,
    base_price_cents: 2000, gross_sales_cents: 2000, discount_cents: 0, tax_cents: 120, total_cents: 2120,
    note: null, source_order_id: 'ORD_SALE', source_line_uid: 'L1',
  }]);
});

Deno.test('paidAt: COMPLETED is always a sale, dated by its last payment', () => {
  const o = (over = {}) => ({ state: 'COMPLETED', total_cents: 317980, created_at: '2026-04-16T23:33:18Z', closed_at: '2026-08-17T23:02:56Z', ...over });
  const t = (id: string, type: string, status: string | null, amount_cents: number, created_at: string) => ({ id, type, status, amount_cents, created_at });
  // A rental invoice: deposit in April, balance in August. Square counts it in August.
  assertEquals(paidAt(o(), [t('a', 'OTHER', null, 305750, '2026-04-28T00:41:52Z'), t('b', 'CASH', null, 12230, '2026-08-17T23:02:56Z')]), '2026-08-17T23:02:56Z');
  // An offline card payment declined after the order completed: Square still counts it.
  assertEquals(paidAt(o({ total_cents: 3000 }), [t('a', 'CARD', 'FAILED', 3000, '2024-09-26T01:22:35Z')]), '2024-09-26T01:22:35Z');
  // No payments at all: when it closed.
  assertEquals(paidAt(o(), []), '2026-08-17T23:02:56Z');
  // A drawer opening is not a payment.
  assertEquals(paidAt(o(), [t('a', 'CASH', null, 100, '2026-04-01T00:00:00Z'), t('b', 'NO_SALE', null, 0, '2026-04-02T00:00:00Z')]), '2026-04-01T00:00:00Z');
});

Deno.test('paidAt: OPEN is a sale once good payments cover the total', () => {
  const o = (over = {}) => ({ state: 'OPEN', total_cents: 1600, created_at: '2024-12-21T22:29:00Z', closed_at: null, ...over });
  const t = (id: string, type: string, status: string | null, amount_cents: number, created_at: string) => ({ id, type, status, amount_cents, created_at });
  assertEquals(paidAt(o(), [t('a', 'CARD', 'CAPTURED', 1600, '2024-12-21T22:29:34Z')]), '2024-12-21T22:29:34Z');
  // Cash App Pay whose payment completed (status read from the payment).
  assertEquals(paidAt(o(), [t('a', 'WALLET', 'COMPLETED', 1600, '2024-12-21T22:29:34Z')]), '2024-12-21T22:29:34Z');
  // Afterpay whose payment failed: Sep 2024 was $160 high counting two of these.
  assertEquals(paidAt(o(), [t('a', 'BUY_NOW_PAY_LATER', 'FAILED', 1600, '2024-09-03T19:55:36Z')]), null);
  assertEquals(paidAt(o(), [t('a', 'CARD', 'FAILED', 1600, '2024-12-26T18:34:14Z')]), null);
  assertEquals(paidAt(o(), [t('a', 'CARD', 'VOIDED', 1600, '2024-12-26T18:34:14Z')]), null);
  // Part-paid is not yet a sale; dated by the payment that completed it.
  assertEquals(paidAt(o(), [t('a', 'CARD', 'CAPTURED', 1000, '2024-12-01T00:00:00Z')]), null);
  assertEquals(paidAt(o(), [t('b', 'CASH', null, 600, '2024-12-02T00:00:00Z'), t('a', 'CARD', 'CAPTURED', 1000, '2024-12-01T00:00:00Z')]), '2024-12-02T00:00:00Z');
  // A 100%-discounted Square Online order: nothing to pay, still a sale.
  assertEquals(paidAt(o({ total_cents: 0 }), []), '2024-12-21T22:29:00Z');
  // An unpaid order with something owing is not.
  assertEquals(paidAt(o(), []), null);
});

Deno.test('paidAt: drafts and cancelled orders are never sales', () => {
  const t = { id: 'a', type: 'CARD', status: 'CAPTURED', amount_cents: 100, created_at: '2026-10-01T00:00:00Z' };
  assertEquals(paidAt({ state: 'CANCELED', total_cents: 100, created_at: '2026-10-01T00:00:00Z', closed_at: null }, [t]), null);
  assertEquals(paidAt({ state: 'DRAFT', total_cents: 0, created_at: '2026-10-01T00:00:00Z', closed_at: null }, []), null);
});

Deno.test('statusless payments: looked up only on OPEN orders, and used by the mapping', () => {
  const open = {
    id: 'O', state: 'OPEN', created_at: '2024-09-03T19:55:00Z', updated_at: '2024-09-03T19:55:40Z', total_money: usd(8000),
    tenders: [
      { id: 'T1', payment_id: 'P_BNPL', type: 'BUY_NOW_PAY_LATER', amount_money: usd(8000), created_at: '2024-09-03T19:55:36Z' },
      { id: 'T2', payment_id: 'P_CARD', type: 'CARD', amount_money: usd(0), created_at: '2024-09-03T19:55:30Z', card_details: { status: 'FAILED' } },
    ],
  };
  assertEquals(paymentsToLookUp(open), ['P_BNPL']);
  assertEquals(paymentsToLookUp({ ...open, state: 'COMPLETED' }), []);
  assertEquals(mapOrder(open, new Map([['P_BNPL', 'FAILED']])).order.paid_at, null);
  assertEquals(mapOrder(open, new Map([['P_BNPL', 'COMPLETED']])).order.paid_at, '2024-09-03T19:55:36Z');
  assertEquals(mapOrder(open, new Map([['P_BNPL', 'COMPLETED']])).tenders[0].status, 'COMPLETED');
});

Deno.test('a Square Online order names its pickup recipient', () => {
  const { order } = mapOrder({
    ...registerSale,
    id: 'ORD_ONLINE',
    source: { name: 'Square Online' },
    fulfillments: [{ type: 'PICKUP', pickup_details: { recipient: { display_name: 'Pat Doe' } } }],
  });
  assertEquals(order.recipient_name, 'Pat Doe');
  assertEquals(mapOrder(registerSale).order.recipient_name, null);
});

Deno.test('catalog: an item, its nested variations, its reporting category; deleted items keep their names', () => {
  const objs = mapCatalogObjects({
    id: 'ITEM_MET', type: 'ITEM', is_deleted: true, updated_at: '2026-10-05T00:00:00Z', version: 9,
    item_data: {
      name: 'Met Live in HD: COSÌ FAN TUTTE', product_type: 'EVENT', reporting_category: { id: 'CAT_MET' },
      categories: [{ id: 'CAT_OTHER' }],
      variations: [{ id: 'VAR_MET', type: 'ITEM_VARIATION', version: 9, item_variation_data: { item_id: 'ITEM_MET', name: 'Adult' } }],
    },
  });
  assertEquals(objs.map((o) => [o.id, o.type, o.item_id, o.name, o.variation_name, o.category_id, o.is_deleted]), [
    ['ITEM_MET', 'ITEM', null, 'Met Live in HD: COSÌ FAN TUTTE', null, 'CAT_MET', true],
    ['VAR_MET', 'ITEM_VARIATION', 'ITEM_MET', null, 'Adult', null, true],
  ]);
  // Older items have only the single category_id.
  assertEquals(mapCatalogObjects({ id: 'I', type: 'ITEM', item_data: { name: 'Popcorn', category_id: 'CAT_POP' } })[0].category_id, 'CAT_POP');
  assertEquals(mapCatalogObjects({ id: 'C', type: 'CATEGORY', category_data: { name: '5 Popcorn' } })[0].name, '5 Popcorn');
  assertEquals(mapCatalogObjects({ id: 'X', type: 'TAX' }), []);
});
