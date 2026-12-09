import { describe, expect, it } from 'vitest';
import { CENTENNIAL_TICKETS, ticketsByMilestone } from './CentennialTicket';

// Production's milestone years on 8 Dec 2026, newest first as the page orders them.
const PROD_YEARS = [
  2026, 2026, 2025, 2025, 2024, 2019, 2014, 2013, 2012, 2008, 2001, 2000, 1999, 1987, 1984, 1979, 1971, 1965, 1958,
  1953, 1952, 1949, 1936, 1935, 1928, 1927, 1926, 1925, 1908,
];
const prod = PROD_YEARS.map((year, i) => ({ id: `m${i}-${year}`, year }));

function pairs(milestones: { id: string; year: number }[]) {
  const map = ticketsByMilestone(milestones);
  return Object.fromEntries(
    [...map].map(([id, t]) => [t.title, milestones.find((m) => m.id === id)!.year]),
  );
}

describe('ticketsByMilestone', () => {
  it('puts every ticket beside the nearest milestone of its decade', () => {
    expect(pairs(prod)).toEqual({
      'The General': 1926,
      'It Happened One Night': 1935,
      'The Red Shoes': 1949,
      'North by Northwest': 1958,
      'Midnight Cowboy': 1965,
      Network: 1979,
      'Who Framed Roger Rabbit': 1987,
      'Fight Club': 1999,
      'Little Miss Sunshine': 2008,
      Inception: 2012,
      Barbie: 2024,
    });
  });

  it('gives each milestone at most one ticket', () => {
    const ids = [...ticketsByMilestone(prod).keys()];
    expect(new Set(ids).size).toBe(CENTENNIAL_TICKETS.length);
  });

  it('never crosses a decade: a decade with no milestone shows no ticket', () => {
    // 1969's nearest milestone overall would be 1971, but that is the 1970s.
    const out = pairs([{ id: 'a', year: 1971 }, { id: 'b', year: 1958 }]);
    expect(out['Midnight Cowboy']).toBeUndefined();
    expect(out['Network']).toBe(1971);
    expect(out['North by Northwest']).toBe(1958);
  });

  it('on a tie, or two milestones in one year, the first in page order wins', () => {
    const map = ticketsByMilestone([
      { id: 'later', year: 2026 },
      { id: 'first2024', year: 2024 },
      { id: 'second2024', year: 2024 },
    ]);
    expect(map.get('first2024')?.title).toBe('Barbie');
    expect(map.has('second2024')).toBe(false);
  });
});
