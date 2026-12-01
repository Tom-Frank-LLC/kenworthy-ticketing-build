/**
 * Requested rental showtimes: when the audience comes, several a day allowed
 * (BRIEF-rental-will-call). The server validates the same way
 * (supabase/functions/_shared/rental_showtimes.ts); this half gives the form
 * a sentence before it submits, and shapes what it sends.
 */
export interface ShowtimeRow {
  date: string;
  time: string;
}

export const EMPTY_SHOWTIME: ShowtimeRow = { date: '', time: '' };

/** Filled rows, without duplicates, in time order. */
export function cleanShowtimes(rows: ShowtimeRow[]): ShowtimeRow[] {
  const seen = new Map<string, ShowtimeRow>();
  for (const r of rows) {
    const date = (r.date ?? '').trim();
    const time = (r.time ?? '').trim().slice(0, 5);
    if (date && time) seen.set(`${date} ${time}`, { date, time });
  }
  return [...seen.values()].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

/** The first problem with these rows, or null. */
export function showtimeProblem(rows: ShowtimeRow[]): string | null {
  for (const r of rows) {
    const d = (r.date ?? '').trim();
    const t = (r.time ?? '').trim();
    if (d && !t) return 'Each showtime needs a start time';
    if (t && !d) return 'Each showtime needs a date';
  }
  if (cleanShowtimes(rows).length > 30) return 'At most 30 showtimes, please';
  return null;
}

/** What a stored jsonb value holds, defensively. */
export function readShowtimes(v: unknown): ShowtimeRow[] {
  if (!Array.isArray(v)) return [];
  return cleanShowtimes(v.map((r: any) => ({ date: String(r?.date ?? ''), time: String(r?.time ?? '') })));
}
