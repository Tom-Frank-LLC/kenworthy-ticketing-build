import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { mapCatalogObjects, mapOrder, paidAt } from './square_mirror.ts';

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
  assertEquals(order.paid_at, '2026-10-03T16:40:00.500Z');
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
  assertEquals(order.paid_at, null);
  assertEquals(lines, [{
    order_id: 'ORD_RETURN', uid: 'RL1', kind: 'return', catalog_object_id: 'VAR_MET', item_type: 'ITEM',
    name: 'Met Live in HD: COSÌ FAN TUTTE', variation_name: 'Adult ~ Saturday, October 3 at 10 AM', quantity: 1,
    base_price_cents: 2000, gross_sales_cents: 2000, discount_cents: 0, tax_cents: 120, total_cents: 2120,
    note: null, source_order_id: 'ORD_SALE', source_line_uid: 'L1',
  }]);
});

Deno.test('paidAt: Square counts an OPEN or COMPLETED order from its first payment that went through', () => {
  const t = (type: string, status: string | null, created_at: string) => ({ type, status, created_at });
  // An invoice: created weeks earlier, counted when paid.
  assertEquals(paidAt('COMPLETED', [t('CARD', 'CAPTURED', '2026-10-20T00:00:00Z')]), '2026-10-20T00:00:00Z');
  // A paid order Square left OPEN.
  assertEquals(paidAt('OPEN', [t('CARD', 'CAPTURED', '2026-10-21T00:00:00Z')]), '2026-10-21T00:00:00Z');
  // Cash App Pay and Afterpay carry no status: they count (Dec 2024 was $160 short without this).
  assertEquals(paidAt('OPEN', [t('WALLET', null, '2024-12-21T22:29:34Z')]), '2024-12-21T22:29:34Z');
  assertEquals(paidAt('OPEN', [t('BUY_NOW_PAY_LATER', null, '2024-12-07T22:05:10Z')]), '2024-12-07T22:05:10Z');
  // A declined card, a voided one, a drawer opening: not money.
  assertEquals(paidAt('OPEN', [t('CARD', 'FAILED', '2024-12-26T18:34:14Z')]), null);
  assertEquals(paidAt('COMPLETED', [t('CARD', 'VOIDED', '2024-12-26T18:34:14Z')]), null);
  assertEquals(paidAt('COMPLETED', [t('NO_SALE', null, '2024-12-26T18:34:14Z')]), null);
  // The first good payment, after a decline.
  assertEquals(paidAt('COMPLETED', [t('CARD', 'FAILED', '2026-10-01T00:00:00Z'), t('CASH', null, '2026-10-01T00:05:00Z')]), '2026-10-01T00:05:00Z');
  // Cancelled and draft orders are never sales, whatever their tenders say.
  assertEquals(paidAt('CANCELED', [t('CARD', 'CAPTURED', '2026-10-01T00:00:00Z')]), null);
  assertEquals(paidAt('DRAFT', []), null);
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
