/**
 * Door admissions from the Square copy (BRIEF-square-sales-mirror, piece 3).
 *
 * A pass holder admitted at the door is rung on the Square register as a $0
 * "… Redeemed" line. The database places each line on a showing
 * (`square_door_admission_lines`, migration 20261207180452): exactly, when the
 * same order also sold an imported ticket; otherwise the showing that started
 * within 2 h after .. 1 h before it was rung; otherwise it waits on the "needs
 * a show" list for an admin. These count as attendance, never as tickets sold:
 * capacity and ticket limits are unchanged.
 */

export type AdmissionHow = 'staff' | 'dismissed' | 'exact' | 'window' | null;

/** One line from `square_door_admission_review`. */
export interface AdmissionLine {
  order_id: string;
  line_uid: string;
  rung_at: string;
  item_name: string;
  variation_name: string | null;
  admitted: number;
  showing_id: string | null;
  showing_start: string | null;
  showing_title: string | null;
  how: AdmissionHow;
  candidates: number;
  note: string | null;
}

/** One row from `square_door_admissions` (per showing and item). */
export interface AdmissionCount {
  showing_id: string;
  item_name: string;
  admitted: number;
}

const num = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

const HOWS = new Set(['staff', 'dismissed', 'exact', 'window']);

export function normaliseAdmissionLine(r: Record<string, unknown>): AdmissionLine {
  const how = r.how == null ? null : String(r.how);
  return {
    order_id: String(r.order_id ?? ''),
    line_uid: String(r.line_uid ?? ''),
    rung_at: String(r.rung_at ?? ''),
    item_name: String(r.item_name ?? ''),
    variation_name: (r.variation_name as string | null) ?? null,
    admitted: num(r.admitted),
    showing_id: (r.showing_id as string | null) ?? null,
    showing_start: (r.showing_start as string | null) ?? null,
    showing_title: (r.showing_title as string | null) ?? null,
    how: how && HOWS.has(how) ? (how as AdmissionHow) : null,
    candidates: num(r.candidates),
    note: (r.note as string | null) ?? null,
  };
}

export function normaliseAdmissionCount(r: Record<string, unknown>): AdmissionCount {
  return {
    showing_id: String(r.showing_id ?? ''),
    item_name: String(r.item_name ?? ''),
    admitted: num(r.admitted),
  };
}

/** People admitted per item across the given rows, largest first, and the total. */
export function admissionsByItem(rows: AdmissionCount[]): { total: number; items: Array<{ name: string; admitted: number }> } {
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.item_name, (by.get(r.item_name) ?? 0) + r.admitted);
  const items = [...by.entries()]
    .map(([name, admitted]) => ({ name: shortAdmissionName(name), admitted }))
    .filter((i) => i.admitted > 0)
    .sort((a, b) => b.admitted - a.admitted);
  return { total: items.reduce((n, i) => n + i.admitted, 0), items };
}

/** "Kenworthy Film Pass Redeemed" -> "Kenworthy Film Pass": the word is implied here. */
export function shortAdmissionName(name: string): string {
  return name.replace(/\s+redeem(ed)?\s*$/i, '').trim() || name;
}

/** Placed, waiting and set aside, in people (not lines). */
export interface AdmissionSummary {
  exact: number;
  window: number;
  staff: number;
  needsShow: number;
  dismissed: number;
  /** exact + window + staff */
  placed: number;
}

export function summariseAdmissions(lines: AdmissionLine[]): AdmissionSummary {
  const s: AdmissionSummary = { exact: 0, window: 0, staff: 0, needsShow: 0, dismissed: 0, placed: 0 };
  for (const l of lines) {
    if (l.how === 'exact') s.exact += l.admitted;
    else if (l.how === 'window') s.window += l.admitted;
    else if (l.how === 'staff') s.staff += l.admitted;
    else if (l.how === 'dismissed') s.dismissed += l.admitted;
    else s.needsShow += l.admitted;
  }
  s.placed = s.exact + s.window + s.staff;
  return s;
}

export const HOW_LABEL: Record<Exclude<AdmissionHow, null>, string> = {
  exact: 'Same order as a ticket',
  window: 'Rung near the start',
  staff: 'Placed by staff',
  dismissed: 'Not a showing',
};

/** A period for the review: a recent month, or a calendar year. */
export interface AdmissionPeriod {
  value: string;
  label: string;
  from: string;
  to: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The last twelve months (this one first), then each year back to 2022, when
 * Square's history starts. `today` is a venue-local YYYY-MM-DD.
 */
export function admissionPeriods(today: string): AdmissionPeriod[] {
  const [y0, m0] = today.split('-').map(Number);
  const out: AdmissionPeriod[] = [];
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  for (let i = 0; i < 12; i++) {
    const idx = (y0 * 12 + (m0 - 1)) - i;
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    out.push({ value: `${y}-${pad(m)}`, label: `${names[m - 1]} ${y}`, from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}` });
  }
  for (let y = y0; y >= 2022; y--) {
    out.push({ value: String(y), label: `All of ${y}`, from: `${y}-01-01`, to: `${y}-12-31` });
  }
  return out;
}
