import { describe, it, expect } from 'vitest';
import { groupTypeCounts, hasTypes, isTierSoldOut, mergeTypeCounts } from './ticketTypeCounts';

// The Grand Kyiv Ballet Nutcracker, 20 Dec 2026, as production returned it.
const rows = [
  { showing_id: 'one', tier_name: 'General Admission', display_order: 0, max_tickets: null, sold: 170 },
  { showing_id: 'one', tier_name: 'Preferred Seating', display_order: 1, max_tickets: 56, sold: 46 },
  { showing_id: 'one', tier_name: null, display_order: null, max_tickets: null, sold: 5 },
  { showing_id: 'seven', tier_name: 'Preferred Seating', display_order: 1, max_tickets: 56, sold: 15 },
  { showing_id: 'seven', tier_name: 'General Admission', display_order: 0, max_tickets: null, sold: 43 },
];

describe('ticket type counts', () => {
  it('groups by showing', () => {
    const m = groupTypeCounts(rows);
    expect(m.get('seven')).toHaveLength(2);
    expect(m.get('one')?.find(c => c.name === null)?.sold).toBe(5);
  });

  it('adds showings together by type name, in the sale order, no type last', () => {
    const m = groupTypeCounts(rows);
    expect(mergeTypeCounts([m.get('one')!, m.get('seven')!])).toEqual([
      { name: 'General Admission', order: 0, sold: 213, max: null },
      // Each show's limit is 56; the total of two shows has none.
      { name: 'Preferred Seating', order: 1, sold: 61, max: null },
      { name: null, order: 0, sold: 5, max: null },
    ]);
  });

  it('says nothing for a showing with no ticket types', () => {
    expect(hasTypes([{ name: null, order: 0, sold: 12, max: null }])).toBe(false);
    expect(hasTypes([])).toBe(false);
    expect(hasTypes(mergeTypeCounts([groupTypeCounts(rows).get('seven')!]))).toBe(true);
  });
});

describe('isTierSoldOut', () => {
  it('is sold out at the limit, and past it', () => {
    expect(isTierSoldOut({ max: 50, sold: 50 })).toBe(true);
    // Celtic Christmas 4 PM Premium: the limit was set after 56 had sold.
    expect(isTierSoldOut({ max: 50, sold: 56 })).toBe(true);
    expect(isTierSoldOut({ max: 50, sold: 49 })).toBe(false);
    expect(isTierSoldOut({ max: null, sold: 500 })).toBe(false);
  });

  it('counts a tier closed at 0 before any sale as worth showing', () => {
    expect(hasTypes([{ name: 'Premium', order: 0, sold: 0, max: 0 }])).toBe(true);
    expect(hasTypes([{ name: 'Premium', order: 0, sold: 0, max: 10 }])).toBe(false);
  });
});
