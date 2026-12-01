// Requested rental showtimes: the times an audience comes, several a day
// allowed (BRIEF-rental-will-call). Pure; shared by rental-request and its tests.

export interface Showtime {
  date: string; // YYYY-MM-DD, as <input type="date"> submits
  time: string; // HH:MM, 24-hour, as <input type="time"> submits
}

export const MAX_SHOWTIMES = 30;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Validate what the form sent. Blank rows are dropped (a row added and never
 * filled in), duplicates collapse, and the result is in time order. A row
 * with one half filled in is an error: it is a showtime the renter meant and
 * we cannot place.
 */
export function parseShowtimes(raw: unknown): { showtimes: Showtime[] } | { error: string } {
  if (raw === undefined || raw === null) return { showtimes: [] };
  if (!Array.isArray(raw)) return { error: 'Showtimes are not valid.' };
  const seen = new Map<string, Showtime>();
  for (const r of raw) {
    const date = String((r as any)?.date ?? '').trim();
    const time = String((r as any)?.time ?? '').trim().slice(0, 5);
    if (!date && !time) continue;
    if (!DATE_RE.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
      return { error: 'Each showtime needs a date.' };
    }
    if (!TIME_RE.test(time)) return { error: 'Each showtime needs a start time.' };
    seen.set(`${date} ${time}`, { date, time });
  }
  if (seen.size > MAX_SHOWTIMES) return { error: `At most ${MAX_SHOWTIMES} showtimes, please.` };
  return { showtimes: [...seen.values()].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)) };
}

/** A ticket price in dollars, or null when blank. */
export function parseTicketPrice(raw: unknown): { price: number | null } | { error: string } {
  if (raw === undefined || raw === null || raw === '') return { price: null };
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 10000) return { error: 'That ticket price is not valid.' };
  return { price: Math.round(n * 100) / 100 };
}
