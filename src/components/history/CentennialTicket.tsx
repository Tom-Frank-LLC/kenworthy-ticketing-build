/**
 * The Centennial Series tickets: one film per decade, 1926–2026, each printed
 * with a (fictional) Kenworthy screening date. On the History timeline each
 * ticket sits in its own printed year (beside that year's milestone, if any),
 * front and back side by side inside the gold Centennial frame.
 *
 * Source art: Dropbox "site build/Website Graphics/100 yr tix/High Quality"
 * (1200x2700 JPEGs) and "Copy of CentennialBorderGold.png" (8100x12300,
 * transparent). Converted with cwebp: tickets resized to 480 wide at -q 85
 * (about 2.8x the widest they show), the frame to 1000 wide at -q 90 -alpha_q 100.
 */
import type { CSSProperties } from 'react';
import frame from '@/assets/optimized/history/centennial/frame-gold.webp';
import generalF from '@/assets/optimized/history/centennial/the-general-front.webp';
import generalB from '@/assets/optimized/history/centennial/the-general-back.webp';
import nightF from '@/assets/optimized/history/centennial/it-happened-one-night-front.webp';
import nightB from '@/assets/optimized/history/centennial/it-happened-one-night-back.webp';
import shoesF from '@/assets/optimized/history/centennial/the-red-shoes-front.webp';
import shoesB from '@/assets/optimized/history/centennial/the-red-shoes-back.webp';
import nbnwF from '@/assets/optimized/history/centennial/north-by-northwest-front.webp';
import nbnwB from '@/assets/optimized/history/centennial/north-by-northwest-back.webp';
import cowboyF from '@/assets/optimized/history/centennial/midnight-cowboy-front.webp';
import cowboyB from '@/assets/optimized/history/centennial/midnight-cowboy-back.webp';
import networkF from '@/assets/optimized/history/centennial/network-front.webp';
import networkB from '@/assets/optimized/history/centennial/network-back.webp';
import rogerF from '@/assets/optimized/history/centennial/who-framed-roger-rabbit-front.webp';
import rogerB from '@/assets/optimized/history/centennial/who-framed-roger-rabbit-back.webp';
import fightF from '@/assets/optimized/history/centennial/fight-club-front.webp';
import fightB from '@/assets/optimized/history/centennial/fight-club-back.webp';
import sunshineF from '@/assets/optimized/history/centennial/little-miss-sunshine-front.webp';
import sunshineB from '@/assets/optimized/history/centennial/little-miss-sunshine-back.webp';
import inceptionF from '@/assets/optimized/history/centennial/inception-front.webp';
import inceptionB from '@/assets/optimized/history/centennial/inception-back.webp';
import barbieF from '@/assets/optimized/history/centennial/barbie-front.webp';
import barbieB from '@/assets/optimized/history/centennial/barbie-back.webp';

export type CentennialTicket = {
  title: string;
  /** The date printed on the ticket, YYYY-MM-DD. */
  date: string;
  front: string;
  back: string;
};

export const CENTENNIAL_TICKETS: CentennialTicket[] = [
  { title: 'The General', date: '1926-02-25', front: generalF, back: generalB },
  { title: 'It Happened One Night', date: '1934-03-10', front: nightF, back: nightB },
  { title: 'The Red Shoes', date: '1948-04-14', front: shoesF, back: shoesB },
  { title: 'North by Northwest', date: '1959-05-20', front: nbnwF, back: nbnwB },
  { title: 'Midnight Cowboy', date: '1969-06-16', front: cowboyF, back: cowboyB },
  { title: 'Network', date: '1976-07-14', front: networkF, back: networkB },
  { title: 'Who Framed Roger Rabbit', date: '1988-08-20', front: rogerF, back: rogerB },
  { title: 'Fight Club', date: '1999-09-15', front: fightF, back: fightB },
  { title: 'Little Miss Sunshine', date: '2006-10-15', front: sunshineF, back: sunshineB },
  { title: 'Inception', date: '2010-11-17', front: inceptionF, back: inceptionB },
  { title: 'Barbie', date: '2023-12-15', front: barbieF, back: barbieB },
];

const yearOf = (t: CentennialTicket) => Number(t.date.slice(0, 4));

export type TimelineRow<M> =
  | { kind: 'milestone'; milestone: M; ticket?: CentennialTicket }
  | { kind: 'ticket'; year: number; ticket: CentennialTicket };

/**
 * The History timeline's rows, newest first: every milestone, plus every
 * ticket in its own printed year. A ticket whose year has a milestone sits
 * beside it (the first in page order, when a year has several); a ticket whose
 * year has none gets a row of its own, between the milestones either side.
 *
 * `milestones` must already be in page order, newest year first. Worked out on
 * the page rather than stored, so it follows milestones as staff add, move or
 * delete them in Admin › Pages › History.
 */
export function timelineRows<M extends { id: string; year: number }>(
  milestones: M[],
  tickets: CentennialTicket[] = CENTENNIAL_TICKETS,
): TimelineRow<M>[] {
  const beside = new Map<string, CentennialTicket>();
  const alone: CentennialTicket[] = [];
  for (const t of tickets) {
    const m = milestones.find((x) => x.year === yearOf(t));
    if (m) beside.set(m.id, t);
    else alone.push(t);
  }
  alone.sort((a, b) => yearOf(b) - yearOf(a));

  const rows: TimelineRow<M>[] = [];
  let next = 0;
  const flushNewerThan = (year: number) => {
    while (next < alone.length && yearOf(alone[next]) > year) {
      rows.push({ kind: 'ticket', year: yearOf(alone[next]), ticket: alone[next] });
      next++;
    }
  };
  for (const m of milestones) {
    flushNewerThan(m.year);
    rows.push({ kind: 'milestone', milestone: m, ticket: beside.get(m.id) });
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
          alt="Ticket back: Celebrating 100 years of cinema, one film for each decade from The General to Barbie"
          loading="lazy"
          width={480}
          height={1080}
          className="w-[46%] h-auto shadow-lg"
        />
      </div>
    </figure>
  );
}
