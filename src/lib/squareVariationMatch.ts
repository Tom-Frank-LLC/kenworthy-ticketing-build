import { formatShowtime } from './datetime';

/**
 * Suggest which Square variation sells a showing, from the variation's name.
 *
 * A rental's payment links sell variations its organiser named in the Square
 * dashboard: "December 12 at 2 PM", "Sat Dec 12 - 2:00pm", "12/12 5PM". Ours
 * are "Saturday, December 12 at 2 PM", and only those match by name on the
 * server (square-showing-variations `plan`). This reads month, day and time
 * out of whatever was typed and compares them with the showing at the venue.
 * It only SUGGESTS: a person confirms every match (BRIEF-rental-will-call).
 */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export interface ParsedWhen {
  month: number | null; // 1-12
  day: number | null;
  minutes: number | null; // minutes after midnight
}

export function parseVariationWhen(name: string): ParsedWhen {
  const s = name.toLowerCase();
  let month: number | null = null;
  let day: number | null = null;

  const named = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?!\d|:)/.exec(s);
  if (named) {
    month = MONTHS.indexOf(named[1]) + 1;
    day = Number(named[2]);
  } else {
    const numeric = /\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/.exec(s);
    if (numeric) {
      month = Number(numeric[1]);
      day = Number(numeric[2]);
    }
  }

  let minutes: number | null = null;
  const t = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/.exec(s) ?? /\b(\d{1,2}):(\d{2})\b/.exec(s);
  if (t) {
    let h = Number(t[1]);
    const m = t[2] ? Number(t[2]) : 0;
    const ampm = t[3]?.[0];
    if (ampm === 'p' && h < 12) h += 12;
    if (ampm === 'a' && h === 12) h = 0;
    if (h <= 23 && m <= 59) minutes = h * 60 + m;
  }
  return { month, day, minutes };
}

/** The variation whose name names this showing's day and time, if exactly one does. */
export function suggestVariation<T extends { id: string; name: string }>(
  startTime: string,
  variations: T[],
): T | null {
  const month = Number(formatShowtime(startTime, 'M'));
  const day = Number(formatShowtime(startTime, 'd'));
  const minutes = Number(formatShowtime(startTime, 'H')) * 60 + Number(formatShowtime(startTime, 'm'));
  const hits = variations.filter((v) => {
    const w = parseVariationWhen(v.name);
    return w.month === month && w.day === day && w.minutes === minutes;
  });
  return hits.length === 1 ? hits[0] : null;
}
