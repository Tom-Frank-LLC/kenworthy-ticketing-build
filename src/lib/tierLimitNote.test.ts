import { describe, it, expect, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { tierLimitNote } from './priceTiers';

const PREMIUM = 'Premium (Reserved Seating in First 5 Rows)';

describe('tierLimitNote', () => {
  it('warns when the limit is below what has already sold', () => {
    const n = tierLimitNote(PREMIUM, 56, '50');
    expect(n?.kind).toBe('over');
    expect(n?.text).toBe(
      `56 sold or on hold, more than this limit of 50. ${PREMIUM} is closed to new sales; the 56 already sold keep their tickets.`,
    );
  });

  it('says sold out at exactly the limit, including a tier closed at 0', () => {
    expect(tierLimitNote(PREMIUM, 50, '50')).toEqual({ kind: 'soldout', text: 'Sold out: 50 sold or on hold, the full limit of 50.' });
    expect(tierLimitNote('Premium', 0, '0')?.kind).toBe('soldout');
  });

  it('gives the plain count otherwise', () => {
    expect(tierLimitNote(PREMIUM, 12, '50')).toEqual({ kind: 'count', text: '12 sold or on hold of 50.' });
    expect(tierLimitNote(PREMIUM, 12, '')).toEqual({ kind: 'count', text: '12 sold or on hold.' });
    // A limit still being typed (not a whole number) is not judged yet.
    expect(tierLimitNote(PREMIUM, 12, '4.5')?.kind).toBe('count');
  });

  it('says nothing when the count is unknown', () => {
    expect(tierLimitNote(PREMIUM, undefined, '50')).toBeNull();
  });
});
