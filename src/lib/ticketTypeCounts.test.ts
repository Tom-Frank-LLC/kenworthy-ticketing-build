import { describe, it, expect } from 'vitest';
import { groupTypeCounts, hasTypes, mergeTypeCounts } from './ticketTypeCounts';

// The Grand Kyiv Ballet Nutcracker, 20 Dec 2026, as production returned it.
const rows = [
  { showing_id: 'one', tier_name: 'General Admission', display_order: 0, sold: 170 },
  { showing_id: 'one', tier_name: 'Preferred Seating', display_order: 1, sold: 46 },
  { showing_id: 'one', tier_name: null, display_order: null, sold: 5 },
  { showing_id: 'seven', tier_name: 'Preferred Seating', display_order: 1, sold: 15 },
  { showing_id: 'seven', tier_name: 'General Admission', display_order: 0, sold: 43 },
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
      { name: 'General Admission', order: 0, sold: 213 },
      { name: 'Preferred Seating', order: 1, sold: 61 },
      { name: null, order: 0, sold: 5 },
    ]);
  });

  it('says nothing for a showing with no ticket types', () => {
    expect(hasTypes([{ name: null, order: 0, sold: 12 }])).toBe(false);
    expect(hasTypes([])).toBe(false);
    expect(hasTypes(mergeTypeCounts([groupTypeCounts(rows).get('seven')!]))).toBe(true);
  });
});
