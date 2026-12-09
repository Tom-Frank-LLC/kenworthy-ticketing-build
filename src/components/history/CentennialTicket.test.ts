import { describe, expect, it } from 'vitest';
import { CENTENNIAL_TICKETS, timelineRows } from './CentennialTicket';

// Production's milestone years on 8 Dec 2026, newest first as the page orders them.
const PROD_YEARS = [
  2026, 2026, 2025, 2025, 2024, 2019, 2014, 2013, 2012, 2008, 2001, 2000, 1999, 1987, 1984, 1979, 1971, 1965, 1958,
  1953, 1952, 1949, 1936, 1935, 1928, 1927, 1926, 1925, 1908,
];
const prod = PROD_YEARS.map((year, i) => ({ id: `m${i}-${year}`, year }));

/** The rows as short labels: "1999 m12-1999 + Fight Club", "2023 ticket Barbie". */
function labels(milestones: { id: string; year: number }[]) {
  return timelineRows(milestones).map((r) =>
    r.kind === 'ticket'
      ? `${r.year} ticket ${r.ticket.title}`
      : `${r.milestone.year} ${r.milestone.id}${r.ticket ? ` + ${r.ticket.title}` : ''}`,
  );
}

describe('timelineRows', () => {
  it('puts a ticket beside a milestone only of its exact year', () => {
    const beside = timelineRows(prod).flatMap((r) =>
      r.kind === 'milestone' && r.ticket ? [[r.ticket.title, r.milestone.year]] : [],
    );
    expect(beside).toEqual([
      ['Fight Club', 1999],
      ['The General', 1926],
    ]);
  });

  it('gives every other ticket a row of its own, in year order among the milestones', () => {
    const l = labels(prod);
    // Barbie (2023) falls between the 2024 and 2019 milestones.
    expect(l.slice(l.indexOf('2024 m4-2024'), l.indexOf('2019 m5-2019') + 1)).toEqual([
      '2024 m4-2024',
      '2023 ticket Barbie',
      '2019 m5-2019',
    ]);
    // Midnight Cowboy (1969) between 1971 and 1965.
    expect(l[l.indexOf('1971 m16-1971') + 1]).toBe('1969 ticket Midnight Cowboy');
    expect(l.filter((x) => x.includes(' ticket ')).map((x) => x.slice(0, 4))).toEqual([
      '2023', '2010', '2006', '1988', '1976', '1969', '1959', '1948', '1934',
    ]);
  });

  it('keeps every milestone, in its order, and shows every ticket exactly once', () => {
    const rows = timelineRows(prod);
    expect(rows.flatMap((r) => (r.kind === 'milestone' ? [r.milestone.id] : []))).toEqual(prod.map((m) => m.id));
    const shown = rows.flatMap((r) => (r.ticket ? [r.ticket.title] : []));
    expect(shown.sort()).toEqual(CENTENNIAL_TICKETS.map((t) => t.title).sort());
  });

  it('when a year has two milestones, the ticket goes beside the first', () => {
    const l = labels([
      { id: 'first', year: 1999 },
      { id: 'second', year: 1999 },
    ]);
    expect(l).toContain('1999 first + Fight Club');
    expect(l).toContain('1999 second');
  });

  it('with no milestones at all, every ticket still shows, newest first', () => {
    expect(labels([]).map((x) => x.slice(0, 4))).toEqual(CENTENNIAL_TICKETS.map((t) => t.date.slice(0, 4)).reverse());
  });
});
