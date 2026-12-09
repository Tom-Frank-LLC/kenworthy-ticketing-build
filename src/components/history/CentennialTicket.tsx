/**
 * The Centennial Series tickets: one film per decade, 1926–2026, each printed
 * with a (fictional) Kenworthy screening date. On the History timeline each
 * ticket has its own row in its printed year, front and back side by side
 * inside the gold Centennial frame, with that year's films across the spine.
 *
 * The tickets are rows of `centennial_tickets`, edited in Admin › Pages ›
 * History (20261209204923). The original eleven came from Dropbox "site
 * build/Website Graphics/100 yr tix/High Quality" (1200x2700 JPEGs), resized
 * to 480 wide WebP at -q 85, in public/images/history/centennial/. The frame,
 * "Copy of CentennialBorderGold.png" (8100x12300, transparent), is not
 * editable: 1000 wide at -q 90 -alpha_q 100.
 */
import type { CSSProperties } from 'react';
import frame from '@/assets/optimized/history/centennial/frame-gold.webp';

export type CentennialTicket = {
  title: string;
  /** The date printed on the ticket, YYYY-MM-DD. */
  date: string;
  front: string;
  back: string;
};

/** A `centennial_tickets` row as the page and the editor read it. */
export type CentennialTicketRow = {
  id: string;
  title: string;
  printed_date: string;
  front_url: string;
  back_url: string;
};

export const CENTENNIAL_TICKET_COLUMNS = 'id, title, printed_date, front_url, back_url';

export function ticketFromRow(r: CentennialTicketRow): CentennialTicket {
  return { title: r.title, date: r.printed_date, front: r.front_url, back: r.back_url };
}

/** Tickets are 480x1080 art: 4 wide to 9 tall. */
export const TICKET_ASPECT = 4 / 9;

export const yearOf = (t: CentennialTicket) => Number(t.date.slice(0, 4));

export type TimelineRow<M> =
  | { kind: 'milestone'; milestone: M }
  | { kind: 'ticket'; year: number; ticket: CentennialTicket };

/**
 * The History timeline's rows, newest first: every milestone, plus every
 * ticket on a row of its own in its printed year. The ticket row carries that
 * year's films across the spine from the ticket, so a ticket never shares a
 * row with a milestone (Tom, 9 Dec 2026). In a year that has milestones too
 * (1926, 1999), the year gets two or more entries and the ticket comes after
 * its milestones.
 *
 * `milestones` must already be in page order, newest year first. Worked out on
 * the page rather than stored, so it follows milestones and tickets as admins
 * add, move or delete them in Admin › Pages › History.
 */
export function timelineRows<M extends { id: string; year: number }>(
  milestones: M[],
  tickets: CentennialTicket[],
): TimelineRow<M>[] {
  const pending = [...tickets].sort((a, b) => yearOf(b) - yearOf(a));
  const rows: TimelineRow<M>[] = [];
  let next = 0;
  const flushNewerThan = (year: number) => {
    while (next < pending.length && yearOf(pending[next]) > year) {
      rows.push({ kind: 'ticket', year: yearOf(pending[next]), ticket: pending[next] });
      next++;
    }
  };
  for (const m of milestones) {
    flushNewerThan(m.year);
    rows.push({ kind: 'milestone', milestone: m });
  }
  flushNewerThan(-Infinity);
  return rows;
}

function printedDate(t: CentennialTicket): string {
  const [y, m, d] = t.date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

/*
 * The frame art is 1000x1519, taller than the tickets need. It is drawn as a
 * CSS border-image so it can be shortened without squashing: the top band
 * (title, K badge, corner flourishes) and the bottom band (flourishes) keep
 * their shape, and only the plain side rails between them are compressed.
 * Measured from the art's alpha channel: rows 238–1347 are plain rails, and
 * the rails sit within 72 px of each side. The slices leave a little margin.
 *
 * Laid out in the art's own units, 1000 wide by FRAME_H tall: tickets
 * (46% of the inner 80% width each → 368 x 828) with 30 units of air above
 * and below, between the 250 top band and 180 bottom band.
 */
const SLICE = { top: 250, side: 80, bottom: 180 };
const AIR = 30;
const TICKET_H = 828;
const FRAME_H = SLICE.top + AIR + TICKET_H + AIR + SLICE.bottom; // 1318
const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;

const frameStyle: CSSProperties = {
  aspectRatio: `1000 / ${FRAME_H}`,
  borderStyle: 'solid',
  borderWidth: 0,
  borderImageSource: `url(${frame})`,
  borderImageSlice: `${SLICE.top} ${SLICE.side} ${SLICE.bottom} ${SLICE.side}`,
  // Percentages of the box: vertical ones of its height, horizontal of its
  // width. Both work out to the art's own scale, so nothing is distorted.
  borderImageWidth: `${pct(SLICE.top, FRAME_H)} ${pct(SLICE.side, 1000)} ${pct(SLICE.bottom, FRAME_H)} ${pct(SLICE.side, 1000)}`,
  borderImageRepeat: 'stretch',
};

/**
 * Where the visible gold sits inside the frame's box, as percentages of its
 * height. The art has transparent margin around it: measured from its alpha
 * channel, the gold runs from row 30 to row 1480 of 1519. Both margins sit in
 * the top and bottom bands, which keep the art's scale, so they are the same
 * number of art units in the shortened frame. Lets something beside a ticket
 * line up with the gold rather than with the transparent edge.
 */
export const FRAME_VISIBLE_INSET = { top: pct(30, FRAME_H), bottom: pct(1519 - 1481, FRAME_H) };

const pairStyle: CSSProperties = {
  top: pct(SLICE.top + AIR, FRAME_H),
  bottom: pct(SLICE.bottom + AIR, FRAME_H),
};

/** Front and back of one ticket, side by side inside the gold frame. Each ticket is 480x1080 (4:9). */
export function CentennialTicketFrame({ ticket, className = '' }: { ticket: CentennialTicket; className?: string }) {
  const when = printedDate(ticket);
  return (
    <figure className={`relative w-full ${className}`} style={frameStyle}>
      <div className="absolute inset-x-[10%] flex items-center justify-center gap-[4%]" style={pairStyle}>
        <img
          src={ticket.front}
          alt={`Centennial Series ticket, front: ${ticket.title}, Kenworthy Theatre, ${when}`}
          loading="lazy"
          width={480}
          height={1080}
          className="w-[46%] h-auto shadow-lg"
        />
        <img
          src={ticket.back}
          alt={`Centennial Series ticket, back: ${ticket.title}`}
          loading="lazy"
          width={480}
          height={1080}
          className="w-[46%] h-auto shadow-lg"
        />
      </div>
    </figure>
  );
}
