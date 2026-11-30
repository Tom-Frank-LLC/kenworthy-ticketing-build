import { describe, expect, it } from 'vitest';
import { groupParties, surnameKey } from './WillCallSheet';

/**
 * The printed door list. A party of ten under one name must be one line that
 * says 10, not ten lines that each say the name — and the list is found by
 * surname, the way people give their name at a door.
 */
describe('groupParties', () => {
  const row = (name: string, start = '2026-12-12T22:00:00Z', scanned = false, how = 'Payment link') =>
    ({ name, email: `${name.split(' ')[0].toLowerCase()}@example.com`, start, scanned, how });
  const pick = (r: ReturnType<typeof row>) => ({
    name: r.name, email: r.email, showingStart: r.start, purchaseType: r.how, checkedIn: r.scanned,
  });

  it('folds one buyer\'s tickets into one line with a count', () => {
    const parties = groupParties([row('Ada Lovelace'), row('Ada Lovelace'), row('Ada Lovelace', undefined, true)], pick);
    expect(parties).toHaveLength(1);
    expect(parties[0]).toMatchObject({ name: 'Ada Lovelace', tickets: 3, checkedIn: 1 });
  });

  it('sorts by surname within each showing, earlier showing first', () => {
    const parties = groupParties(
      [row('Zed Adams', '2026-12-13T01:00:00Z'), row('Bea Young'), row('Cal Brown'), row('Ann Young', '2026-12-13T01:00:00Z')],
      pick,
    );
    expect(parties.map((p) => p.name)).toEqual(['Cal Brown', 'Bea Young', 'Zed Adams', 'Ann Young']);
  });

  it('keeps the same name at two different showings apart', () => {
    const parties = groupParties([row('Ada Lovelace'), row('Ada Lovelace', '2026-12-13T01:00:00Z')], pick);
    expect(parties.map((p) => p.tickets)).toEqual([1, 1]);
  });

  it('surnameKey reads the last word', () => {
    expect(surnameKey('Mary Ann Evans') < surnameKey('Ada Lovelace')).toBe(true);
  });
});
