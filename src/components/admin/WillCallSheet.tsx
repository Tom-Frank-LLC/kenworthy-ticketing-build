import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { formatShowtime } from '@/lib/datetime';

/** One party on the door list: everyone bought under one name, for one showing. */
export interface WillCallParty {
  name: string;
  email: string;
  tickets: number;
  checkedIn: number;
  showingStart: string | null;
  purchaseType: string;
}

/** Last word of a name, for sorting a door list the way people look for themselves. */
export const surnameKey = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return `${(parts[parts.length - 1] ?? '').toLowerCase()} ${name.toLowerCase()}`;
};

/**
 * Group ticket rows into parties: same name, same email, same showing.
 *
 * Generic over the row so AttendeeSheet can hand over what it already loaded;
 * the door needs "Smith — 4", not four lines that each say Smith.
 */
export function groupParties<T>(
  rows: T[],
  pick: (r: T) => Omit<WillCallParty, 'tickets' | 'checkedIn'> & { checkedIn: boolean },
): WillCallParty[] {
  const parties = new Map<string, WillCallParty>();
  for (const r of rows) {
    const p = pick(r);
    const key = [p.name.toLowerCase(), p.email.toLowerCase(), p.showingStart ?? '', p.purchaseType].join('|');
    const had = parties.get(key);
    if (had) {
      had.tickets += 1;
      had.checkedIn += p.checkedIn ? 1 : 0;
    } else {
      parties.set(key, { ...p, tickets: 1, checkedIn: p.checkedIn ? 1 : 0 });
    }
  }
  return [...parties.values()].sort(
    (a, b) => (a.showingStart ?? '').localeCompare(b.showingStart ?? '') || surnameKey(a.name).localeCompare(surnameKey(b.name)),
  );
}

/**
 * A printable will-call list: one line per party, a box to tick at the door.
 *
 * Built like StickerSheet, for the same reasons, which are documented there:
 * it portals to <body> because its print rule hides every other top-level
 * element, and it hard-codes its colours because it is a sheet of paper, not
 * app chrome. Sizes are in rem, never px (CLAUDE.md, design constraints).
 *
 * It must not be opened while a Radix modal is up: the modal makes everything
 * outside itself unclickable, this sheet included. AttendeeSheet closes its
 * drawer before showing this.
 */
export function WillCallSheet({
  title,
  parties,
  onDone,
}: {
  title: string;
  parties: WillCallParty[];
  onDone: () => void;
}) {
  const tickets = parties.reduce((n, p) => n + p.tickets, 0);
  const multiShowing = new Set(parties.map((p) => p.showingStart)).size > 1;

  return createPortal(
    <div className="print-root will-call">
      <style>{`
        .print-root.will-call {
          position: fixed;
          inset: 0;
          z-index: 60;
          overflow: auto;
          background: #ffffff;
          color: #000000;
          padding: 1.25rem;
          font-family: Helvetica, Arial, sans-serif;
        }
        @media print {
          body > *:not(.print-root) { display: none !important; }
          .print-root.will-call { position: static; overflow: visible; padding: 0; z-index: auto; }
          .will-call__controls { display: none !important; }
          @page { margin: 0.5in; }
        }
        .will-call h1 { font-size: 1.4rem; font-weight: 700; margin: 0 0 0.25rem; }
        .will-call__sub { font-size: 0.85rem; color: #333; margin-bottom: 1rem; }
        .will-call table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
        .will-call th { text-align: left; border-bottom: 2px solid #000; padding: 0.35rem 0.5rem; }
        .will-call td { border-bottom: 1px solid #bbb; padding: 0.45rem 0.5rem; vertical-align: top; }
        .will-call tr { break-inside: avoid; page-break-inside: avoid; }
        .will-call .box { width: 1.6rem; }
        .will-call .box span { display: inline-block; width: 0.9rem; height: 0.9rem; border: 1.5px solid #000; }
        .will-call .num { text-align: right; font-weight: 700; }
        .will-call .muted { color: #333; font-size: 0.8rem; }
        .will-call-btn {
          display: inline-flex; align-items: center; gap: 0.375rem;
          border-radius: 6px; padding: 0.5rem 0.9rem;
          font: 600 0.875rem/1 Helvetica, Arial, sans-serif;
          cursor: pointer; border: 1px solid transparent;
        }
        .will-call-btn--primary { background: #26211d; color: #ffffff; }
        .will-call-btn--primary:hover { background: #3a332d; }
        .will-call-btn--secondary { background: #ffffff; color: #26211d; border-color: #c9c2ba; }
        .will-call-btn--secondary:hover { background: #f2efea; }
        .will-call-btn:focus-visible { outline: 2px solid #7c4dcc; outline-offset: 2px; }
      `}</style>

      <div className="will-call__controls" style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
        <button type="button" className="will-call-btn will-call-btn--primary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print list
        </button>
        <button type="button" className="will-call-btn will-call-btn--secondary" onClick={onDone}>
          Done
        </button>
      </div>

      <h1>{title}: will-call</h1>
      <div className="will-call__sub">
        {tickets} ticket{tickets === 1 ? '' : 's'} · {parties.length} name{parties.length === 1 ? '' : 's'} · printed{' '}
        {formatShowtime(new Date().toISOString(), 'EEE d MMM, h:mm a')}
      </div>

      <table>
        <thead>
          <tr>
            <th className="box" aria-label="Arrived" />
            <th>Name</th>
            {multiShowing && <th>Showing</th>}
            <th>How bought</th>
            <th className="num">Tickets</th>
          </tr>
        </thead>
        <tbody>
          {parties.map((p, i) => (
            <tr key={i}>
              <td className="box"><span /></td>
              <td>
                {p.name}
                {p.email && <div className="muted">{p.email}</div>}
              </td>
              {multiShowing && (
                <td>{p.showingStart ? formatShowtime(p.showingStart, 'EEE d MMM, h:mm a') : ''}</td>
              )}
              <td>
                {p.purchaseType}
                {p.checkedIn > 0 && <div className="muted">{p.checkedIn} already checked in</div>}
              </td>
              <td className="num">{p.tickets}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>,
    document.body,
  );
}
