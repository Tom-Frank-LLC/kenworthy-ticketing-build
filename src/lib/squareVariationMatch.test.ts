import { describe, expect, it } from 'vitest';
import { parseVariationWhen, suggestVariation } from './squareVariationMatch';

describe('parseVariationWhen', () => {
  it("reads the names MBC's payment links used", () => {
    expect(parseVariationWhen('December 12 at 2 PM')).toEqual({ month: 12, day: 12, minutes: 14 * 60 });
    expect(parseVariationWhen('December 12 at 5 PM')).toEqual({ month: 12, day: 12, minutes: 17 * 60 });
  });
  it('reads our own names and other spellings', () => {
    expect(parseVariationWhen('Saturday, December 12 at 7:30 PM')).toEqual({ month: 12, day: 12, minutes: 19 * 60 + 30 });
    expect(parseVariationWhen('Sat Dec 12 - 2:00pm')).toEqual({ month: 12, day: 12, minutes: 14 * 60 });
    expect(parseVariationWhen('12/12 5PM')).toEqual({ month: 12, day: 12, minutes: 17 * 60 });
    expect(parseVariationWhen('Jan 3, 12 p.m.')).toEqual({ month: 1, day: 3, minutes: 12 * 60 });
  });
  it('leaves out what is not there', () => {
    expect(parseVariationWhen('Regular')).toEqual({ month: null, day: null, minutes: null });
  });
});

describe('suggestVariation', () => {
  const vs = [
    { id: 'HL6V', name: 'December 12 at 2 PM' },
    { id: 'ZXN7', name: 'December 12 at 5 PM' },
  ];
  it('matches each Nutcracker showing to its variation, at the venue', () => {
    // 2 PM and 5 PM Pacific on 12 Dec 2026
    expect(suggestVariation('2026-12-12T22:00:00Z', vs)?.id).toBe('HL6V');
    expect(suggestVariation('2026-12-13T01:00:00Z', vs)?.id).toBe('ZXN7');
  });
  it('suggests nothing when nothing, or more than one, matches', () => {
    expect(suggestVariation('2026-12-13T03:00:00Z', vs)).toBeNull();
    expect(suggestVariation('2026-12-12T22:00:00Z', [...vs, { id: 'DUP', name: 'Dec 12 2pm' }])).toBeNull();
  });
});
